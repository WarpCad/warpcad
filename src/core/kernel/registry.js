// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The `op` → kernel-call map (`Initial design.md` §4).
 *
 * Every op the document can name has exactly one entry here, and this is the only
 * module in the project that calls `@jscad/modeling` primitives and booleans
 * directly. Two things are encoded per entry, and they are orthogonal:
 *
 * - **`kind`** — `'native'` entries build geometry themselves; `'composite'` entries
 *   hold a recipe that expands into more op records and build nothing. Composite is
 *   the default for library items; native is the minority exception reserved for the
 *   base vocabulary (primitives, transforms, booleans — there is nothing left to
 *   compose *them* from) and, later, for genuinely procedural point-sampled geometry.
 * - **`operandCount`** — `0` for ops that create geometry from nothing, `1` for
 *   single-object edits, `'2+'` for ops needing two or more. This is the mechanism
 *   `CLAUDE.md`'s creation-vs-operation rule asks for: the UI reads
 *   {@link acceptsOperandCount} to decide whether a tool is enabled for the current
 *   selection, instead of hardcoding a duplicate list of which tools need operands.
 *   Every future catalogue entry copies this shape, so it is worth getting right now.
 *
 * ## Unit and convention boundaries
 *
 * This module is where document units meet kernel units. Documents are millimetres,
 * Z-up (`CLAUDE.md`), which `@jscad/modeling` matches, so lengths pass through. Two
 * things do not pass through and are converted here, once:
 *
 * - **Diameters.** The V1 libraries and the fastener tables talk in diameters;
 *   `@jscad/modeling` takes radii. `params.diameter` is halved at the call site.
 * - **Angles.** Any future rotation op takes degrees in `params` (human-facing, per
 *   §5) and converts to radians here — never in a component, never in a recipe.
 *
 * @module core/kernel/registry
 */

import modeling from '@jscad/modeling'

// See group.js: default import, not named, so this runs under raw Node ESM too.
const { booleans, extrusions, geometries, maths, measurements, primitives, transforms } = modeling

import { chamferRim, filletRim } from './fillet.js'
import { flushOperands, snapToFlush } from './flush.js'
import { offset } from './offset.js'
import {
  add,
  align,
  bisect,
  boxCenterOf,
  calcCenterWith,
  calcSnap,
  createGroup,
  enlarge,
  fit,
  isGroup,
  mapGeometry,
  mapParts,
  mergeInto,
  mirror,
  partNameProblem,
  pick,
  removePart,
  renamePart,
  setPartHidden,
  snap,
} from './group.js'
import { label } from './text.js'
import { assertRecordColor } from './colors.js'
import { buildLoft } from './loft.js'
import { splitWithJoint } from './split.js'
import { importMesh, meshValueOf } from './recipes/importMesh.js'
import {
  EXTRUSION_DEFAULTS as SKETCH_EXTRUSION_DEFAULTS,
  regionOf as sketchRegionOf,
  sketchProblem,
  sliceTransformMm,
  validateSketchParams,
} from '../../sketch/profile.js'
import { loftRings } from '../../sketch/resample.js'
import { groovedHerringbone } from './groove.js'
import { buildTwist, evenTwist } from './twist.js'
import { assembleShaft, shaftFeature } from './shaft.js'
import {
  LEGACY_POLICY,
  LEGACY_SEGMENTS,
  MAX_TWIST_STEPS,
  minTwistSteps,
  rimSlicesFor,
  isSegments,
  MAX_SEGMENTS,
  MIN_EXPLICIT_SEGMENTS,
  segmentsFor,
  twistStepsFor,
} from './tessellation.js'
import { bolt, defaultFitFor, normalizeBoltParams } from './recipes/hardware.bolt.js'
import { nut } from './recipes/hardware.nut.js'
import { washer } from './recipes/hardware.washer.js'
import { bearing } from './recipes/hardware.bearing.js'
import { spur } from './recipes/gear.spur.js'
import { ring } from './recipes/gear.ring.js'
import { rack } from './recipes/gear.rack.js'
import { pair } from './recipes/gear.pair.js'
import { bevel } from './recipes/gear.bevel.js'
import { bevelPair } from './recipes/gear.bevelPair.js'
import { worm } from './recipes/gear.worm.js'
import { wormWheel } from './recipes/gear.wormWheel.js'
import { wormPair } from './recipes/gear.wormPair.js'
import { planetary } from './recipes/gear.planetary.js'
import { rod } from './recipes/thread.rod.js'
import { THREAD_HOLE_DRILL_PARTS, hole as threadHole } from './recipes/thread.hole.js'
import { nut as threadNut } from './recipes/thread.nut.js'
import { THREAD_PAIR_DRILL_PARTS, pair as threadPair } from './recipes/thread.pair.js'
import { butt as hingeButt } from './recipes/hinge.butt.js'
import { clevis as hingeClevis } from './recipes/hinge.clevis.js'
import { HINGE_DRILL_PARTS } from './recipes/hinge.common.js'
import { buildThread } from './thread.js'
import { GearAliasError } from '../gear/aliases.js'
import { GEAR_ADDABLE_PARAMS, GEAR_OPS, GEAR_STRUCTURED_PARAMS, GEAR_UI, canonicalGearParams, gearParamSchema, reconcileGearEdit } from '../gear/catalogue.js'
import { HINGE_OPS, HINGE_UI, hingeChoiceDependencies, hingeParamSchema } from '../hinge/catalogue.js'
import { THREAD_OPS, THREAD_UI, normalizeThreadParams, reconcileThreadEdit, threadParamSchema } from '../thread/catalogue.js'
import { bevelConeDimensions, bevelProfile } from '../gear/bevel.js'
import { GearParameterError, gearDimensions } from '../gear/dimensions.js'
import { HANDEDNESS, MAX_TWIST_DEG } from '../gear/helix.js'
import { boreLoopMm, hasShaftFeatures, shaftPlan } from '../gear/hub.js'
import { internalProfile, ringGearDimensions, ringToothHalfAngleRadAt } from '../gear/internal.js'
import { involuteProfile, toothHalfAngleRadAt } from '../gear/involute.js'
import { GearLimitError, RACK_LIMITS, RING_LIMITS, WORM_LIMITS, checkGearLimits } from '../gear/limits.js'
import { rackProfile } from '../gear/rack.js'
import { wormDimensions, wormSection } from '../gear/worm.js'
import { screw, SCREW_HEADS } from './recipes/hardware.screw.js'
import { anchor } from './recipes/kit.anchor.js'
import { board } from './recipes/kit.board.js'
import { boardFrame } from './recipes/kit.boardFrame.js'
import { phone, phoneDisplayName, resolvePhone } from './recipes/kit.phone.js'
import {
  DEFAULT_PHONE_CASE,
  DEFAULT_PHONE_MODEL,
  LEGACY_PHONE_CASE,
  PHONE_CASES,
  PHONE_MODELS,
} from './recipes/phoneModels.js'
import { activeCoolingFan } from './recipes/raspberrypi.activeCoolingFan.js'
import { BPLUS_DRILL_PARTS, BPLUS_KEEP_OUT_PREFIX, BPLUS_MODELS, BPLUS_PART_ALIASES, DEFAULT_CLEARANCE_MM, bplus } from './recipes/raspberrypi.bplus.js'
import { boltSpecs } from './tables/bolt-specs.js'
import { nutSpecs } from './tables/nut-specs.js'
import { screwSpecs } from './tables/screw-specs.js'
import { washerSpecs } from './tables/washer-specs.js'
import { bearingSpecs } from './tables/bearing-specs.js'
import { FIT_CLEARANCE_MM } from './tables/fit-clearances.js'
import { DEFAULT_SIZE_BY_TYPE, FASTENER_TYPES, fastenerSpecs } from './tables/fastener-specs.js'
import { CAMERA_MODULE_MODELS, cameraModule } from './recipes/raspberrypi.cameraModule.js'
import { hat } from './recipes/raspberrypi.hat.js'
import { hatStandoff } from './recipes/raspberrypi.hatStandoff.js'
import { hyperPixel4Rectangular } from './recipes/raspberrypi.hyperPixel4Rectangular.js'
import { miniPiTFT } from './recipes/raspberrypi.miniPiTFT.js'
import { piTFT22 } from './recipes/raspberrypi.piTFT22.js'
import { piTFT24 } from './recipes/raspberrypi.piTFT24.js'
import { SCREEN_MODELS, screen } from './recipes/raspberrypi.screen.js'
import { spacer } from './recipes/raspberrypi.spacer.js'
import { touchDisplay7inch } from './recipes/raspberrypi.touchDisplay7inch.js'
import { touchScreen2 } from './recipes/raspberrypi.touchScreen2.js'
import { UserFacingError } from '../userError.js'

/** @typedef {import('@jscad/modeling').geometries.geom3.Geom3} Geom3 */
/** @typedef {import('@jscad/modeling').geometries.geom2.Geom2} Geom2 */
/** @typedef {import('./group.js').Group} Group */
/**
 * What a native op's `build` may hand back. Almost always a solid. Two exceptions,
 * both narrow and both deliberate: the `profile.*` pair (TODO/core-012) produces and
 * consumes the flat `geom2` profiles a composite kit recipe subtracts and extrudes
 * before anything renders, and the `group.*` pair (TODO/core-013) hands back the
 * `Group` it moved, parts intact, so the next record can still name one of them.
 * Only a *named* record's value reaches the mesh bridge, and a `Group` collapses to
 * a solid on the way in (`group.js`'s `add`), so nothing downstream widens.
 *
 * @typedef {Geom3 | Geom2 | Group} KernelGeometry
 */
/**
 * One operand as a `rawOperands` op sees it: the value still un-combined, and the
 * piece names the record addressed it by, if any (TODO/core-013).
 *
 * @typedef {object} ResolvedOperand
 * @property {Geom3 | Group} value The value bound to the id, *not* flattened.
 * @property {string} [pieces] Comma-separated part names; absent means the whole thing.
 */
/** @typedef {[number, number, number]} Vec3Mm */

/**
 * How a record names an operand: a bare id — every op's shape, and the only shape
 * before TODO/core-013 — or `{ id, pieces }`, naming a subset of that record's parts.
 * The ops that accept the second form are the ones carrying `subPartOperands`:
 * `group.snap`/`group.align` (TODO/core-013) and the three `boolean.*` ops
 * (TODO/core-024). Every other op rejects it rather than quietly consuming the whole
 * thing. See `index.js`'s `normalizeRef`.
 *
 * @typedef {string | { id: string, pieces?: string }} OperandRef
 */

/**
 * One line of the document, or one line of a composite recipe's expansion — the
 * schema is the same either way (`Initial design.md` §3), which is what lets both
 * replay through one fold.
 *
 * @typedef {object} OpRecord
 * @property {string} [id] Referenceable by `target`/`operands` from later records.
 * @property {string} op Registry key.
 * @property {Record<string, any>} [params] Plain JSON; never a function or code.
 * @property {OperandRef} [target] The primary operand.
 * @property {OperandRef[]} [operands] Additional operands.
 * @property {string} [supersedes] Id of the record whose *logical body* this
 *   record replaces — a move or a turn of an existing object rather than a new
 *   one. `src/core/document.js` reads this to report one body per lineage instead
 *   of one per record; the kernel fold itself ignores it. See that module's
 *   supersession note.
 * @property {string[]} [consumes] Ids of the logical bodies this record **retires
 *   into itself** — a boolean or a grouping, where two or more existing bodies go
 *   in and one new one comes out (TODO/ui-014). Mutually exclusive with
 *   `supersedes`, and a different claim: `supersedes` *continues* one body's
 *   identity, while a consuming record is its own new body that happens to have
 *   been built from others. Like `supersedes`, the kernel fold ignores it
 *   entirely — it is `src/core/document.js` that stops reporting the operands as
 *   independently selectable bodies.
 * @property {string} [name] Names the result as a part of the resulting group.
 * @property {boolean} [hidden] Named but excluded from the group's default combine.
 * @property {number} [color] The named part's colour as a `0xRRGGBB` integer
 *   (TODO/core-026). Composite recipes set it from V1's `.color(name)` through
 *   `./colors.js`'s `v1ColorToRecord`. Absent means uncoloured, not a default colour.
 * @property {number} [colorAlpha] Its alpha in `(0, 1]` — V1's `.color(name, alpha)`.
 *   Omitted when 1, and never present without `color`. Doubles as `colorOverride`'s
 *   own alpha on a `style.recolor` record (TODO/data-005) — the two colour fields
 *   never coexist on one record, so one alpha field serves both.
 * @property {number | null} [colorOverride] A **user** colour override, `0xRRGGBB`
 *   (TODO/data-005) — distinct from `color`, which is a composite recipe's own
 *   baked-in default. Only ever set on a `style.recolor` record; the kernel fold
 *   does not interpret it, exactly as it does not interpret `hidden` or `color`.
 *   `null` is a **reset** of that record's key back to the default (TODO/ui-037's
 *   `document.clearColorOverride`). Left out beside a `colorAlpha` (`TODO/FIND-ai-073`), the record
 *   is an opacity with **no colour**: the theme, or a recipe colour, colours the part.
 * @property {boolean} [keepPartColors] On a whole-body `style.recolor` record (`TODO/ui-174`):
 *   each part keeps its recipe colour at the record's alpha, and `colorOverride` paints only a
 *   part with none. Only ever `true`.
 * @property {string} [subPart] Narrows a `style.recolor` record's `colorOverride`
 *   to one named part of the superseded body's `Group` (TODO/data-005), mirroring
 *   `ui-016`'s single-part selection address rather than `pieces`'s comma-list
 *   operand addressing (TODO/core-024) — a colour override always targets exactly
 *   one part, never a set. Absent means the override applies to the whole body.
 * @property {{ ref?: string, param?: string, var?: string, in: any[] }} [when] A **condition**
 *   (`TODO/ui-052`): the record takes part in the fold only while the body `ref` names
 *   has its `param` set to one of the values in `in` — "this cut-out only exists on a
 *   Pi 4" — or (`TODO/core-050`) while the project variable `var` holds one of them. One
 *   enum (or yes/no) value, membership only, plain JSON; `src/core/condition.js`
 *   evaluates it and `src/core/document.js`'s fold honours it. The kernel fold itself
 *   never reads it — by the time a record reaches `evaluate`, the document has already
 *   decided whether it takes part.
 */

/**
 * @typedef {object} BuildArgs
 * @property {Record<string, any>} params The record's `params`, plain JSON.
 * @property {Geom3[]} inputs Resolved operand geometry, `target` first. Typed as
 *   solids because that is what almost every op consumes; the two op families that
 *   consume something else narrow it themselves, since the fold does not track which
 *   flavour of geometry an id holds (see {@link KernelGeometry}).
 *   `profile.extrudeLinear` is handed a `geom2`; an entry declaring `rawOperands` is
 *   handed {@link ResolvedOperand}s instead of geometry at all.
 * @property {ResolvedOperand} [base] A `subPartOperands` entry that is not `rawOperands`
 *   (the three booleans) also gets its first operand un-combined, with its `pieces`, so
 *   `params.keepParts` can cut just the named parts and keep the rest (`TODO/FIND-ai-041`).
 * @property {import('./tessellation.js').TessellationPolicy} [policy] The design's
 *   resolution (`TODO/core-035`). A curve whose record carries no explicit `segments`
 *   takes its count from this; absent means `legacy`, the old fixed 32.
 * @property {boolean} [exactBooleans] Set inside a built-in recipe's expansion: the three
 *   booleans skip the flush rule (`TODO/FIND-core-111`) and run on their operands as built.
 */

/** @typedef {(params: any, tables: any) => OpRecord[]} Recipe */

/**
 * @typedef {object} OpUiOption
 * @property {any} value The param value this option sets.
 * @property {string} label Human name for it, e.g. `"Pi 5"`.
 */

/**
 * @typedef {object} OpUiChoice
 * @property {string} param Which param the control sets — always one of
 *   {@link OpUi}`.defaults`' own keys, so the row opens showing its real default.
 * @property {string} label Label for the control itself, e.g. `"Model"`.
 * @property {readonly OpUiOption[]} options Every value the recipe accepts.
 * @property {boolean} [open] The options are presets: the param takes other values too
 *   (`TODO/ui-057`: a gear's helix angle), so no schema treats them as the whole list.
 * @property {(params: Record<string, any>) => readonly OpUiOption[]} [optionsFor] Options
 *   that depend on the row's other choices (`TODO/core-060`: a fastener's **Size** list
 *   follows its **Type**). Given the row's current params, the values this control may
 *   offer; `options` is then the list for the row's `defaults`, for a renderer that does
 *   not read this.
 */

/**
 * @typedef {object} OpUi
 * @property {string} label Human name for the op — the Library panel's row title.
 * @property {Record<string, any>} defaults Params a fresh instance is created with.
 * @property {OpUiChoice} [choice] A variant the user picks **before** dragging
 *   (`TODO/ui-031`). Present on the two recipes that are one factory parameterised
 *   by `model` (`core-014a`'s "one factory, not one draggable per revision"), and
 *   on nothing else: a row with no choice is a fixed shape the way a Bolt is. The
 *   panel renders whatever is here and names no recipe of its own, so a third
 *   variant-bearing recipe is a change in this file alone.
 * @property {readonly OpUiChoice[]} [extraChoices] More variants picked before the drag,
 *   beside {@link OpUi}`.choice` (`TODO/core-057`: a phone's **Case** beside its **Model**).
 *   Each one's `param` is a key of `defaults`, like `choice`'s.
 * @property {(params: Record<string, any>) => string} [nameFor] The label a dropped
 *   instance is numbered from, when it depends on the params chosen (`iPhone 17 Pro in
 *   Slim case`); `label` is used when absent.
 * @property {Record<string, any>} [absent] What a record that does **not** carry a key
 *   behaves as, where that differs from `defaults` (a pre-core-057 phone has no `case` and
 *   is the TechWeave estimate) — so the Inspector shows what the geometry really is.
 * @property {boolean} [orderedBySchema] The Inspector lists the fields in the param
 *   schema's order (`TODO/ui-057`: gears), not the order the record happens to carry them.
 * @property {'sketch'} [editor] Dropping this row opens an editor instead of committing a
 *   record (`TODO/sketch-001`): a Sketch has no geometry until the user draws it, so the
 *   drop places the editor's plane and Done appends the one record. `defaults` is then
 *   only what the placement ghost previews.
 */

/**
 * Build a `model` choice out of a recipe's **own** exported list of valid models.
 *
 * Derived rather than hand-copied on purpose: a sixth camera added to
 * `recipes/raspberrypi.cameraModule.js` appears in the panel automatically, and
 * cannot silently go missing the way a second list would drift. Only the labels
 * are written here, because a display name is not something the recipe knows.
 *
 * @param {readonly any[]} values The recipe's exported model list.
 * @param {Record<string, string>} labels Display name per model, keyed by `String(value)`.
 * @param {string} [controlLabel] What the control itself is called — `"Screen model"`
 *   where a bare "Model" would not say which thing's model it is (`TODO/core-058`).
 * @returns {OpUiChoice}
 */
function modelChoice(values, labels, controlLabel = 'Model') {
  return Object.freeze({
    param: 'model',
    label: controlLabel,
    options: Object.freeze(
      values.map((value) => {
        const label = labels[String(value)]
        if (!label) throw new Error(`modelChoice: no label for model ${JSON.stringify(value)}`)
        return Object.freeze({ value, label })
      })
    ),
  })
}

/**
 * What each fastener Type is called — on the Library row, in the Inspector, and in the
 * AI partner's schema (`TODO/core-060`).
 *
 * @type {Readonly<Record<import('./tables/fastener-specs.js').FastenerType, string>>}
 */
const FASTENER_TYPE_LABELS = Object.freeze({
  socket: 'Socket cap',
  hex: 'Hex head',
  pan: 'Pan head',
  flat: 'Flat head',
  woodPan: 'Wood screw, pan head',
  woodFlat: 'Wood screw, flat head',
})

/** @type {readonly OpUiOption[]} */
const FASTENER_TYPE_OPTIONS = Object.freeze(
  FASTENER_TYPES.map((type) => Object.freeze({ value: type, label: FASTENER_TYPE_LABELS[type] }))
)

/**
 * Display name per `raspberrypi.screen` model (`TODO/core-058`) — the six labels each
 * screen carried as its own Library row, kept so a dropped screen is still called what
 * it was called before the rows collapsed into one.
 *
 * @type {Readonly<Record<string, string>>}
 */
const SCREEN_LABELS = Object.freeze({
  touchDisplay7inch: '7-inch Touch Display',
  touchScreen2: 'Touchscreen 2',
  hyperPixel4Rectangular: 'HyperPixel 4',
  miniPiTFT: 'Mini PiTFT',
  piTFT22: 'PiTFT 2.2',
  piTFT24: 'PiTFT 2.4',
})

/**
 * @typedef {object} RegistryEntry
 * @property {'native' | 'composite'} kind
 * @property {0 | 1 | '2+'} operandCount How many operands the op consumes.
 * @property {(args: BuildArgs) => KernelGeometry} [build] Native ops only.
 * @property {boolean} [rawOperands] Native ops only. The fold flattens every operand
 *   to a solid before `build` sees it, which is right for a boolean or a transform
 *   and wrong for the `group.*` pair — snapping a bolt by its head needs the head,
 *   and the result has to keep the thread and tap so the next record can name them.
 *   Setting this asks the fold for {@link ResolvedOperand}s instead. The `group.*`
 *   pair and the `transform.*` ops use it; anything else consuming a composite
 *   still gets the combined solid.
 * @property {boolean} [subPartOperands] May an operand be addressed as
 *   `{ id, pieces }` — a named subset of a composite's parts (TODO/core-024)?
 *   Orthogonal to `rawOperands`, which asks a different question (does `build` see
 *   the value un-combined?): `group.snap`/`group.align` set both, the three
 *   `boolean.*` ops set only this one and still receive a flat solid, and
 *   `transform.*` sets only `rawOperands` because it must keep a group whole.
 *   Without this flag the fold refuses a `pieces` address rather than dropping it,
 *   since dropping it would consume the whole bolt while the record plainly says
 *   `tap`.
 * @property {Recipe} [recipe] Composite ops only.
 * @property {string} [resultId] Composite ops only (`TODO/core-037`). When set, the op's
 *   value is the expansion's record with this id — un-combined, parts intact — rather than
 *   the group of its *named* records. A user part is a captured body's lineage, whose
 *   answer is its terminal record's value; the built-in recipes leave this unset.
 * @property {true} [separateParts] Composite ops only (`TODO/FIND-core-088`): the recipe builds
 *   its named parts clear of each other — they may touch, never interpenetrate — so the fold
 *   marks its group (`group.js`'s `markSeparateParts`) and an export writes each part as its own
 *   shell instead of their union. A **declaration by the recipe's author**, never inferred from
 *   geometry: set it only where a spec proves the parts clear (the gear assemblies' interference
 *   sweeps), and never on a recipe whose parts overlap on purpose (a bolt's head and thread).
 * @property {Readonly<Record<string, NumberParamSchema>>} [paramSchema] Runtime composites
 *   only (`TODO/ui-055`): the numbers a user part exposes, which is what lets the Inspector
 *   show them as fields and `paramEdit.js` validate an edit — the same path the built-in
 *   composites' static table feeds. Absent (and so read-only) for a part exposing nothing.
 * @property {OpUi} [ui] Present on ops the UI offers as a catalogue row.
 */

/**
 * A native entry: it builds geometry itself.
 *
 * @param {0 | 1 | '2+'} operandCount
 * @param {(args: BuildArgs) => KernelGeometry} build
 * @param {OpUi} [ui] Catalogue metadata; see {@link OpUi} and `src/core/library.js`.
 * @returns {RegistryEntry}
 */
function native(operandCount, build, ui) {
  return Object.freeze(
    ui
      ? { kind: 'native', operandCount, build, ui: Object.freeze(ui) }
      : { kind: 'native', operandCount, build }
  )
}

/**
 * A native entry that wants its operands un-combined **and** may be addressed by
 * sub-part. See `rawOperands` and `subPartOperands` on {@link RegistryEntry}.
 *
 * @param {0 | 1 | '2+'} operandCount
 * @param {(args: BuildArgs) => KernelGeometry} build
 * @returns {RegistryEntry}
 */
function rawNative(operandCount, build) {
  return Object.freeze({
    kind: 'native',
    operandCount,
    rawOperands: true,
    subPartOperands: true,
    build,
  })
}

/**
 * A native entry that receives its operand **un-combined but whole** — a group in,
 * a group out — and refuses a sub-part address (TODO/core-024).
 *
 * The `transform.*` ops (plus `style.recolor`/`group.removePart`/`group.setPartHidden`/`group.renamePart`, for the reasons
 * their own entries give; `transform.mirror` builds a new body rather than editing
 * one, but must keep its copy whole for the same reason). A transform edits one
 * body *in place*: honouring a `pieces` address would have to throw away the parts
 * it did not name, so a record saying "move the bolt's head" would silently delete
 * the thread. Refusing is the same reasoning the fold has always applied, now
 * stated as a property of the op rather than as a property of being flattened.
 *
 * @param {0 | 1 | '2+'} operandCount
 * @param {(args: BuildArgs) => KernelGeometry} build
 * @returns {RegistryEntry}
 */
function wholeGroupNative(operandCount, build) {
  return Object.freeze({ kind: 'native', operandCount, rawOperands: true, build })
}

/**
 * A native entry whose operands arrive **flattened, but may be flattened from a
 * named subset of a composite's parts** (TODO/core-024).
 *
 * The three booleans. A boolean consumes its operands into one new solid, so
 * naming a subset costs nothing that was not already being discarded — which is
 * exactly what makes it safe here and unsafe on a transform. The real `.jscad`
 * corpus behind this decision does it constantly and in both directions:
 * `.subtract([bolt.combine('tap')])`, `.subtract([motor.combine('pto,screw1,
 * screw2')])`, `.union(pi.combine('ethernet,usb1,usb2'))`.
 *
 * @param {0 | 1 | '2+'} operandCount
 * @param {(args: BuildArgs) => KernelGeometry} build
 * @returns {RegistryEntry}
 */
function subPartNative(operandCount, build) {
  return Object.freeze({ kind: 'native', operandCount, subPartOperands: true, build })
}

/**
 * A composite entry: it expands into more op records and builds nothing.
 *
 * The optional `ui` is the same catalogue metadata {@link native} already takes,
 * threaded through here by `TODO/ui-030` so a recipe can earn a Library row on
 * exactly the same terms a primitive does — one mechanism reading the registry,
 * not a second hand-maintained list of "the composites worth offering". A recipe
 * without it stays invisible to the panel, which is how `kit.*` and
 * `raspberrypi.*` remain out of scope until `ui-031` gives them one.
 *
 * @param {0 | 1 | '2+'} operandCount
 * @param {Recipe} recipe
 * @param {OpUi} [ui] Catalogue metadata; see {@link OpUi} and `src/core/library.js`.
 * @param {{ separateParts?: boolean }} [options] `separateParts`: see {@link RegistryEntry}.
 * @returns {RegistryEntry}
 */
function composite(operandCount, recipe, ui, options = {}) {
  return Object.freeze({
    kind: 'composite',
    operandCount,
    recipe,
    ...(ui ? { ui: Object.freeze(ui) } : {}),
    ...(options.separateParts === true ? { separateParts: /** @type {true} */ (true) } : {}),
  })
}

/**
 * The options of a composite whose parts never interpenetrate (`TODO/FIND-core-088`): see
 * {@link RegistryEntry}'s `separateParts`.
 */
const ASSEMBLY = Object.freeze({ separateParts: true })

/**
 * The two operands a `group.*` op needs: the thing being moved, then the thing it is
 * moved against. `operandCount` cannot say "exactly two" — its vocabulary is
 * `0 | 1 | '2+'`, and widening it would change the UI's tool-enablement contract for
 * every op — so `'2+'` gates the selection and this makes the extra operand loud
 * rather than silently ignored.
 *
 * @param {any[]} inputs
 * @param {string} op
 * @returns {[ResolvedOperand, ResolvedOperand]}
 */
function requireTwoOperands(inputs, op) {
  if (inputs.length !== 2) {
    throw new Error(
      `${op}: expected exactly 2 operands — the item to move, then the item to move ` +
        `it against — got ${inputs.length}`
    )
  }
  return /** @type {[ResolvedOperand, ResolvedOperand]} */ (inputs)
}

/** Every field a `group.merge` member may carry. */
const MERGE_MEMBER_FIELDS = Object.freeze(new Set(['name', 'prefix', 'hidden', 'colors']))

/**
 * Add one `group.merge` member to the group so far (TODO/core-076): one part if it has a `name`,
 * its parts merged in if it does not. See the op's own comment.
 *
 * @param {import('./group.js').Group} group
 * @param {Geom3 | import('./group.js').Group} value
 * @param {any} member
 * @returns {import('./group.js').Group}
 */
function mergeMember(group, value, member) {
  if (typeof member !== 'object' || member === null || Array.isArray(member)) {
    throw new Error(`a member must be an object, got ${JSON.stringify(member)}`)
  }
  const unknown = Object.keys(member).find((key) => !MERGE_MEMBER_FIELDS.has(key))
  if (unknown !== undefined) throw new Error(`unknown field "${unknown}"`)
  const { name, prefix, hidden, colors } = member
  if (hidden !== undefined && typeof hidden !== 'boolean') throw new Error(`hidden must be true or false, got ${JSON.stringify(hidden)}`)
  if (colors !== undefined && (typeof colors !== 'object' || colors === null || Array.isArray(colors))) {
    throw new Error(`colors must map part names to colours, got ${JSON.stringify(colors)}`)
  }
  if (name === undefined) {
    if (!isGroup(value)) throw new Error('this is a plain solid with no parts to merge, so it needs a name')
    return mergeInto(group, value, { prefix, hidden, colors })
  }
  if (prefix !== undefined) throw new Error('prefix cannot sit beside name, which is already the whole part name')
  if (typeof name !== 'string') throw new Error(`name must be text, got ${JSON.stringify(name)}`)
  const refusal = partNameProblem(name)
  if (refusal !== null) throw new Error(refusal)
  // `add` overwrites a name it already has, on purpose, for recipes. Never here.
  if (Object.hasOwn(group.parts, name)) throw new UserFacingError('registry/is-already-a-part-of-this-group', `"${name}" is already a part of this group`)
  const own = colors !== undefined && Object.hasOwn(colors, name) ? colors[name] : undefined
  if (own !== undefined && own?.color === undefined) throw new UserFacingError('registry/part-has-a-colour-entry-with-no-colour', `part "${name}" has a colour entry with no colour`)
  return add(group, value, name, { hidden, color: own?.color, colorAlpha: own?.colorAlpha })
}

/**
 * The single operand of a one-operand `rawOperands` op, typed (TODO/core-024).
 *
 * The count itself is already guaranteed by `assertOperandCount` in the fold; this
 * is the narrowing {@link requireTwoOperands} does for the `group.*` pair, for the
 * two `transform.*` ops that consume exactly one.
 *
 * @param {any[]} inputs
 * @returns {ResolvedOperand}
 */
function soleOperand(inputs) {
  return /** @type {ResolvedOperand} */ (inputs[0])
}

/**
 * @param {unknown} axes
 * @param {string} op
 * @returns {string}
 */
function requireAxes(axes, op) {
  if (typeof axes !== 'string' || axes.length === 0) {
    throw new Error(
      `${op}: axes must name one or more of x, y, z — e.g. "z" or "xy" — got ${String(axes)}`
    )
  }
  return axes
}

/**
 * The flush rule's name for a registry boolean (`TODO/FIND-core-111`).
 *
 * @param {string} op `boolean.union`, `boolean.subtract` or `boolean.intersect`.
 * @returns {import('./flush.js').FlushOp}
 */
function flushOpOf(op) {
  return /** @type {import('./flush.js').FlushOp} */ (op.slice('boolean.'.length))
}

/**
 * A boolean's result when its record sets `params.keepParts` (`TODO/FIND-ai-041`): the base
 * group with each named part run through `apply` against the other operands, the rest kept.
 * `undefined` when the flag is off, so the caller builds the flat result it always has.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @param {ResolvedOperand | undefined} base The first operand un-combined, from the fold.
 * @param {Geom3[]} inputs Every operand flattened, base first.
 * @param {boolean | undefined} exactBooleans Skip the flush rule (inside a built-in recipe).
 * @param {(part: Geom3, others: Geom3[]) => Geom3} apply
 * @returns {Group | undefined}
 */
function keepingParts(op, params, base, inputs, exactBooleans, apply) {
  if (params.keepParts === undefined || params.keepParts === false) return undefined
  if (params.keepParts !== true) throw new Error(`${op}: keepParts must be true or false, got ${JSON.stringify(params.keepParts)}`)
  if (base === undefined || base.pieces === undefined || !isGroup(base.value)) {
    throw new Error(`${op}: keepParts needs a first operand that names parts of a group ({ id, pieces })`)
  }
  const named = base.pieces.split(',').map((piece) => piece.trim())
  if (op === 'boolean.union' && named.length !== 1) {
    throw new Error(`${op}: keepParts joins the other operands into one part, so name one part, got "${base.pieces}"`)
  }
  const others = inputs.slice(1)
  // TODO/FIND-core-089: a subtract or an intersect only shrinks the named parts, so a gear set
  // drilled one gear at a time still exports as separate pieces. A union may grow a part into
  // another, so it keeps today's behaviour: the marks go and the set is unioned.
  const clearance = op === 'boolean.union' ? {} : { clearance: /** @type {const} */ ('keep') }
  // TODO/FIND-core-111: each named part is the base its cut is flush against.
  const against = (/** @type {Geom3} */ part) => (exactBooleans === true ? others : others.map((other) => snapToFlush(flushOpOf(op), part, other)))
  return mapParts(base.value, base.pieces, (part) => apply(part, against(part)), clearance)
}

/**
 * What a `group.*` op measures its reference against: the whole value, or just the
 * parts the record named. The fold has already checked that a named-pieces operand
 * really is a group, so this cannot be handed a bare solid with pieces set.
 *
 * @param {ResolvedOperand} operand
 * @returns {Geom3 | Group}
 */
function referenceOf(operand) {
  return operand.pieces === undefined
    ? operand.value
    : pick(/** @type {Group} */ (operand.value), operand.pieces)
}

/**
 * Positive, finite millimetre value or a clear error — degenerate dimensions produce
 * empty or self-intersecting solids downstream rather than failing loudly, so they
 * are rejected at the boundary (`CLAUDE.md`: cover the degenerate cases).
 *
 * @param {unknown} value
 * @param {string} label Parameter name, used in the error message.
 * @param {string} op
 * @returns {number}
 */
function requirePositive(value, label, op) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${op}: ${label} must be a positive number of millimetres, got ${String(value)}`)
  }
  return value
}

/**
 * A record's own `segments` count (`TODO/core-128`), checked before JSCAD sees it. Absent
 * stays absent, so the caller's `??` takes the design resolution's count.
 *
 * @param {unknown} value
 * @param {string} op
 * @returns {number | null}
 */
function requireSegments(value, op) {
  if (value === undefined || value === null) return null
  if (!isSegments(value)) {
    throw new Error(
      `${op}: segments must be a whole number from ${MIN_EXPLICIT_SEGMENTS} to ${MAX_SEGMENTS}, got ${String(value)}`
    )
  }
  return /** @type {number} */ (value)
}

/**
 * Like {@link requirePositive}, but zero is a meaningful value rather than a
 * degenerate one — a cone's top radius of zero is the point of a cone, not a
 * mistake.
 *
 * @param {unknown} value
 * @param {string} label
 * @param {string} op
 * @returns {number}
 */
function requireNonNegative(value, label, op) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(
      `${op}: ${label} must be a non-negative number of millimetres, got ${String(value)}`
    )
  }
  return value
}

/**
 * `@jscad/modeling`'s own `EPS`, which its `roundedRectangle` subtracts before
 * comparing a corner radius against the half-dimension. Mirrored here so this
 * module's error message wins for every radius upstream would have rejected,
 * including the sliver just below the half-dimension.
 */
const KERNEL_EPS_MM = 1e-5

/**
 * A rounded corner cannot be larger than the half-dimension it has to fit inside —
 * upstream throws "roundRadius must be smaller than the radius of all dimensions",
 * which names neither the op nor the parameter a user actually typed.
 *
 * @param {number} radiusMm
 * @param {number} smallerSideMm The shorter of the two side lengths.
 * @param {string} label Parameter name, as the caller's own params spell it.
 * @param {string} op
 * @returns {void}
 */
function assertCornerRadiusFits(radiusMm, smallerSideMm, label, op) {
  if (radiusMm > 0 && radiusMm >= smallerSideMm / 2 - KERNEL_EPS_MM) {
    throw new Error(
      `${op}: ${label} must be smaller than half the shortest side ` +
        `(${smallerSideMm / 2} mm), got ${radiusMm}`
    )
  }
}

/**
 * A geometry's type name, for an error message. `@jscad/modeling` values are plain
 * objects with no constructor to report, so this reads their shape instead.
 *
 * @param {unknown} value
 * @returns {string}
 */
function describeGeometry(value) {
  if (geometries.geom3.isA(value)) return 'a 3D solid (geom3)'
  if (geometries.path2.isA(value)) return 'a 2D path (path2)'
  return typeof value === 'object' && value !== null ? 'an unrecognised geometry' : String(value)
}

/**
 * The segment count every curve used before `TODO/core-035` — `@jscad/modeling`'s own
 * cylinder default. Now the `legacy` resolution's fixed count: a record with no explicit
 * `segments` takes its count from the design resolution via {@link segmentsFor}, and
 * only a `legacy` document still gets this.
 */
export const DEFAULT_SEGMENTS = LEGACY_SEGMENTS

/**
 * Degrees to radians. V1 rotations were in degrees and the UI stays in degrees; the
 * registry is the single place that conversion happens (`Initial design.md` §5).
 *
 * @param {number} degrees
 * @returns {number} Radians.
 */
export function degToRad(degrees) {
  return (degrees * Math.PI) / 180
}


// ## The Sketch primitive (TODO/sketch-001)
//
// A sketch is a way of *defining* a primitive, the way a hexagon is a 6-sided profile
// extruded to a height: a stack of 2D slices whose closed outlines are Solid or Hole, and
// one extrusion method. `src/sketch/profile.js` owns the data model and every static
// check; this is the only place it becomes `@jscad/modeling` geometry.
//
// `center` is the body's **origin** — where the sketch plane sits — not a bounding-box
// centre as for the other primitives: a sketch drawn off-centre must stay where it was
// drawn. Angles arrive in degrees and are converted by `degToRad`, here and nowhere else.

const SKETCH_OP = 'primitive.sketch'

/**
 * What the placement ghost previews while a Sketch row is dragged: a thin 40 mm square,
 * which reads as "a flat plane goes here". Never committed by a drop — see `OpUi.editor`.
 */
const SKETCH_GHOST_DEFAULTS = Object.freeze({
  slices: [{ id: 's1', zMm: 0, profiles: [{ id: 'ghost', kind: 'rect', role: 'solid', centerMm: [0, 0], widthMm: 40, heightMm: 40 }] }],
  extrusion: { method: 'linear', heightMm: 0.5, twistDeg: 0, twistSteps: 1 },
})

/**
 * One slice's region as point lists, with the slice's own **Offset** and **Twist** applied
 * (`TODO/sketch-008`) — the one place a slice transform reaches the kernel, so every
 * extrusion method honours it the same way.
 *
 * @param {import('../../sketch/profile.js').Slice} slice
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {import('../../sketch/profile.js').Region}
 */
function sketchSliceRegion(slice, policy) {
  const region = sketchRegionOf(slice, (profile) =>
    profile.kind === 'circle' ? segmentsFor(profile.radiusMm, policy) : 64
  )
  if (!slice.offsetMm && !slice.rotateDeg) return region
  const steps = region.steps.map((step) => ({ ...step, pointsMm: sliceTransformMm(slice, step.pointsMm) }))
  return {
    ...region,
    steps,
    solids: steps.filter((step) => step.role === 'solid').map((step) => step.pointsMm),
    holes: steps.filter((step) => step.role === 'hole').map((step) => step.pointsMm),
  }
}

/**
 * One slice's region as a `geom2`: closed outlines applied largest first — a solid
 * unioned in, a hole subtracted — so a solid drawn inside a hole survives as an island.
 *
 * @param {import('../../sketch/profile.js').Slice} slice
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom2}
 */
function sketchSliceGeom2(slice, policy) {
  const region = sketchSliceRegion(slice, policy)
  /** @type {Geom2 | null} */
  let shape = null
  for (const step of region.steps) {
    const outline = primitives.polygon({ points: step.pointsMm })
    if (step.role === 'solid') shape = shape === null ? outline : booleans.union(shape, outline)
    else if (shape !== null) shape = booleans.subtract(shape, outline)
  }
  if (shape === null || geometries.geom2.toSides(shape).length === 0) {
    throw new Error(`${SKETCH_OP}: the holes cover every solid outline, so there is nothing left to extrude`)
  }
  return shape
}

/**
 * Two neighbouring slices of a Loft, by id, whose Twist could not be followed.
 *
 * @typedef {{ lowerId: string, upperId: string }} UnfollowedTwist
 */

/** @type {WeakMap<object, UnfollowedTwist[]>} */
const unfollowedTwists = new WeakMap()

/**
 * The pairs of slices a built Loft joined without following their Twist (`TODO/ui-230`), noted
 * while it was built, so nothing is matched twice.
 *
 * @param {object} geometry What `primitive.sketch` built.
 * @returns {UnfollowedTwist[] | undefined} `undefined` when there is none.
 */
export function unfollowedTwistsOf(geometry) {
  return unfollowedTwists.get(geometry)
}

/**
 * Build a sketch body.
 *
 * @param {Record<string, any>} params
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom3}
 */
function buildSketch(params, policy) {
  // Untrusted input first (a document can arrive from a URL): a malformed shape is named,
  // never handed to the kernel. Then the static Done gate, so the kernel and the editor
  // refuse a sketch for the same reason in the same words.
  const shape = validateSketchParams(params)
  if (shape !== null) throw new Error(`${SKETCH_OP}: ${shape}`)
  const problem = sketchProblem(/** @type {any} */ (params))
  if (problem !== null) throw new Error(`${SKETCH_OP}: ${problem}`)

  /** @type {'linear' | 'revolve' | 'helical' | 'outline' | 'loft'} */
  const method = params.extrusion.method
  const options = { ...SKETCH_EXTRUSION_DEFAULTS[method], ...params.extrusion }
  const [first] = params.slices

  /** @type {Geom3} */
  let solid
  /** @type {UnfollowedTwist[] | undefined} */
  let unfollowed
  if (method === 'linear') {
    // A twist takes the gear path (`twistedExtrude`): steps derived from the design's
    // resolution, an explicit count checked against the floor (TODO/core-083). Twist steps
    // of 1 is the default and means "automatic"; one slab cannot turn, it folds into a
    // bow-tie (27% of the volume at 90°).
    const profile = sketchSliceGeom2(first, policy)
    solid =
      options.twistDeg === 0
        ? extrusions.extrudeLinear({ height: options.heightMm }, profile)
        : twistedExtrude(
            profile,
            options.heightMm,
            {
              twistDeg: options.twistDeg,
              twistSteps: options.twistSteps === 1 ? undefined : options.twistSteps,
              autoStepDeg: sketchTwistStepDeg(profile),
            },
            policy
          )
  } else if (method === 'revolve') {
    // Sketch X is the radius and sketch Y the height; the axis is local Z.
    // `sketchProblem` has already refused an outline crossing x = 0, so upstream's
    // silent `overflow: 'cap'` never runs.
    solid = extrusions.extrudeRotate(
      { angle: degToRad(options.angleDeg), startAngle: degToRad(options.startAngleDeg), segments: options.segments },
      sketchSliceGeom2(first, policy)
    )
  } else if (method === 'helical') {
    solid = extrusions.extrudeHelical(
      {
        angle: degToRad(options.turns * 360),
        startAngle: 0,
        pitch: options.pitchMm,
        endOffset: options.endOffsetMm,
        segmentsPerRotation: options.segmentsPerTurn,
      },
      sketchSliceGeom2(first, policy)
    )
  } else if (method === 'outline') {
    // Each closed outline becomes a wall; Solid/Hole is deliberately ignored here — the
    // Extrude panel says so.
    const walls = sketchSliceRegion(first, policy).steps.map((step) =>
      extrusions.extrudeRectangular(
        // `extrudeRectangular` expands the outline by `size` on *each* side, so the wall
        // it makes is twice `size` thick (read from extrudeRectangularGeom2.js, and
        // measured: 2 mm in gave a 4 mm wall). `wallMm` is the wall a user means.
        { size: options.wallMm / 2, height: options.heightMm },
        primitives.polygon({ points: step.pointsMm })
      )
    )
    solid = walls.length === 1 ? walls[0] : booleans.union(walls)
  } else {
    // Loft: one Solid outline per slice (sketchProblem enforced it), resampled so
    // `buildLoft` can wall them by vertex index.
    const byHeight = [...params.slices].sort((a, b) => a.zMm - b.zMm)
    solid = buildLoft(
      loftRings(
        params.slices.map((/** @type {import('../../sketch/profile.js').Slice} */ slice) => ({
          zMm: slice.zMm,
          pointsMm: sketchSliceRegion(slice, policy).solids[0],
          // Corners are matched before the Twist, so typing one never joins the wrong ones.
          ...(slice.rotateDeg ? { untwistedMm: sketchSliceRegion({ ...slice, rotateDeg: 0 }, policy).solids[0] } : {}),
        })),
        options.resolution,
        (lower) => {
          unfollowed = lower.map((index) => ({ lowerId: byHeight[index].id, upperId: byHeight[index + 1].id }))
        }
      )
    )
  }

  // Linear/Revolve/Helical/Outline build from z = 0; the slice's own offset lifts them.
  // Loft's rings already sit at their own Z.
  const lift = method === 'loft' ? 0 : first.zMm
  const center = params.center ?? [0, 0, 0]
  const placed = transforms.translate([center[0], center[1], center[2] + lift], solid)
  if (unfollowed) unfollowedTwists.set(placed, unfollowed)
  return placed
}

// ## The gear profile (TODO/core-041, `docs/decisions/gears.md` Decisions 3-4)
//
// `src/core/gear/involute.js` returns points; this is where they become a `geom2`, and
// where the design's resolution becomes points per flank — the generator never sees a
// policy, and no recipe chooses a sampling.

const GEAR_PROFILE_OP = 'profile.gear'

/** `profile.gear`'s own vocabulary: canonical names only, no aliases (those are the recipe's). */
// `helixAngleDeg` makes the outline a helical gear's transverse section (TODO/core-042); the
// hand and the herringbone are the extrude's, so they are not profile params.
const GEAR_PROFILE_PARAMS = Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'profileShift', 'clearanceMm', 'backlashMm', 'helixAngleDeg'])

/**
 * `profile.gear`'s vocabulary per `kind` (Decision 2's `'external' | 'internal' | 'rack'`,
 * TODO/core-043, and `'bevel'`, TODO/core-045: the large-end section of a bevel gear, whose
 * `pitchConeAngleDeg` is the recipe's to compute from the pair; and `'worm'`, TODO/core-047: a
 * worm's transverse section, which `profile.extrudeLinear`'s `leadMm` twists). `kind` is optional and
 * defaults to `'external'`, so every `gear.spur` record written before the ring and rack
 * existed reads exactly as it did.
 *
 * @type {Readonly<Record<GearProfileKind, readonly string[]>>}
 */
const GEAR_PROFILE_PARAMS_BY_KIND = Object.freeze({
  external: GEAR_PROFILE_PARAMS,
  internal: Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'clearanceMm', 'backlashMm', 'helixAngleDeg', 'rimThicknessMm']),
  rack: Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'clearanceMm', 'backlashMm', 'heightMm']),
  bevel: Object.freeze(['teeth', 'moduleMm', 'pressureAngleDeg', 'clearanceMm', 'backlashMm', 'pitchConeAngleDeg']),
  // TODO/core-047: the worm's transverse section — `moduleMm` and `pressureAngleDeg` axial.
  worm: Object.freeze(['starts', 'moduleMm', 'pressureAngleDeg', 'pitchDiameterMm', 'clearanceMm', 'backlashMm']),
})

/** @typedef {'external' | 'internal' | 'rack' | 'bevel' | 'worm'} GearProfileKind */

/** Decision 4: `legacy` samples each flank with a fixed 8 points. */
const LEGACY_POINTS_PER_FLANK = 8
/** Decision 4's ceiling on points per flank, whatever the tolerance asks for. */
const MAX_POINTS_PER_FLANK = 64

/**
 * Segments across half a land (tip or root) spanning `halfSpanRad` at `radiusMm`: the
 * full circle's count under `policy`, scaled to the span. At least 1.
 *
 * @param {number} radiusMm
 * @param {number} halfSpanRad
 * @param {import('./tessellation.js').TessellationPolicy} policy
 * @returns {number}
 */
function landSegmentsFor(radiusMm, halfSpanRad, policy) {
  if (!(halfSpanRad > 0)) return 1
  return Math.max(1, Math.ceil((segmentsFor(radiusMm, policy) * halfSpanRad) / (2 * Math.PI)))
}

/**
 * Sampling for one gear under the design's resolution (Decision 4).
 *
 * Flank points are chosen so the involute's chordal error is within `toleranceMm`: the
 * outline samples the involute evenly in roll angle `t`, along which the tangent turns by
 * `Δt` and the radius of curvature is `r_b · t`, largest at the tip — so a step
 * `Δt = 2 acos(1 − tol / (r_b · t_tip))` bounds the sag everywhere. The trochoid root
 * shares the count. Clamped to `[minSegments / 4, 64]`; `legacy` is a fixed 8.
 *
 * @param {import('../gear/dimensions.js').GearDimensions} dims
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {{ pointsPerFlank: number, tipSegments: number, rootSegments: number }}
 */
function gearProfileResolution(dims, policy) {
  return flankSampling(
    {
      baseRadiusMm: dims.baseRadiusMm,
      flankInnerRadiusMm: Math.max(dims.involuteStartRadiusMm, dims.baseRadiusMm),
      flankOuterRadiusMm: dims.outsideRadiusMm,
      tipRadiusMm: dims.outsideRadiusMm,
      tipHalfRad: toothHalfAngleRadAt(dims, dims.outsideRadiusMm),
      rootRadiusMm: dims.rootRadiusMm,
      rootHalfRad: Math.PI / dims.teeth - toothHalfAngleRadAt(dims, dims.rootRadiusMm),
    },
    policy
  )
}

/**
 * The same sampling rule for a ring gear (TODO/core-043): its flank runs from the tip
 * (inner) circle out to the root circle, so the curvature that bounds the step is the
 * root's.
 *
 * @param {import('../gear/internal.js').RingGearDimensions} dims
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {{ pointsPerFlank: number, tipSegments: number, rootSegments: number }}
 */
function ringProfileResolution(dims, policy) {
  return flankSampling(
    {
      baseRadiusMm: dims.baseRadiusMm,
      flankInnerRadiusMm: dims.tipRadiusMm,
      flankOuterRadiusMm: dims.rootRadiusMm,
      tipRadiusMm: dims.tipRadiusMm,
      tipHalfRad: ringToothHalfAngleRadAt(dims, dims.tipRadiusMm),
      rootRadiusMm: dims.rootRadiusMm,
      rootHalfRad: Math.PI / dims.teeth - ringToothHalfAngleRadAt(dims, dims.rootRadiusMm),
    },
    policy
  )
}

/**
 * Decision 4's rule for any involute flank: points evenly in roll angle at a step whose
 * chordal sag at the outer end (the largest radius of curvature, `r_b · t`) is within
 * `toleranceMm`; lands scaled from the circle's own segment count.
 *
 * @param {{ baseRadiusMm: number, flankInnerRadiusMm: number, flankOuterRadiusMm: number,
 *   tipRadiusMm: number, tipHalfRad: number, rootRadiusMm: number, rootHalfRad: number }} flank
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {{ pointsPerFlank: number, tipSegments: number, rootSegments: number }}
 */
function flankSampling(flank, policy) {
  const active = policy ?? LEGACY_POLICY
  const tipSegments = landSegmentsFor(flank.tipRadiusMm, flank.tipHalfRad, active)
  const rootSegments = landSegmentsFor(flank.rootRadiusMm, flank.rootHalfRad, active)
  if (active.toleranceMm === null) {
    return { pointsPerFlank: LEGACY_POINTS_PER_FLANK, tipSegments, rootSegments }
  }
  const rb = flank.baseRadiusMm
  const rollAt = (/** @type {number} */ r) => Math.sqrt(Math.max(0, (r / rb) ** 2 - 1))
  const tOuter = rollAt(flank.flankOuterRadiusMm)
  const tInner = rollAt(flank.flankInnerRadiusMm)
  const curvatureMm = rb * tOuter
  const floor = Math.ceil(active.minSegments / 4)
  let points = floor
  if (curvatureMm > active.toleranceMm) {
    const stepRad = 2 * Math.acos(1 - active.toleranceMm / curvatureMm)
    points = Math.ceil((tOuter - tInner) / stepRad)
  }
  return {
    pointsPerFlank: Math.min(MAX_POINTS_PER_FLANK, Math.max(floor, points)),
    tipSegments,
    rootSegments,
  }
}

/**
 * Build `profile.gear`: the external spur outline as a `geom2`, tooth 0 on +X, centred on
 * the origin. The caps are checked before anything is sampled.
 *
 * @param {Record<string, any>} params
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom2}
 */
function buildGearProfile(params, policy) {
  const op = GEAR_PROFILE_OP
  const { kind = 'external', ...gearParams } = params
  if (!Object.prototype.hasOwnProperty.call(GEAR_PROFILE_PARAMS_BY_KIND, kind)) {
    throw new GearLimitError(`${op}: kind must be 'external', 'internal', 'rack', 'bevel' or 'worm', got ${String(kind)}`, 'kind')
  }
  const vocabulary = GEAR_PROFILE_PARAMS_BY_KIND[/** @type {GearProfileKind} */ (kind)]
  // Canonical names only: the recipes resolve aliases before they emit this record.
  for (const key of Object.keys(gearParams)) {
    if (!vocabulary.includes(key)) {
      throw new GearAliasError(`${op}: unknown param ${key} for kind ${kind} — expected ${vocabulary.join(', ')}`, 'unknown-param', key)
    }
  }
  if (kind === 'internal') checkGearLimits(gearParams, { op, required: ['teeth', 'moduleMm'], limits: RING_LIMITS })
  else if (kind === 'rack') checkGearLimits(gearParams, { op, required: ['moduleMm'], limits: RACK_LIMITS })
  else if (kind === 'worm') checkGearLimits(gearParams, { op, required: ['starts', 'moduleMm', 'pitchDiameterMm'], limits: WORM_LIMITS })
  else checkGearLimits(gearParams, { op, required: kind === 'bevel' ? ['teeth', 'moduleMm', 'pitchConeAngleDeg'] : ['teeth', 'moduleMm'] })
  try {
    if (kind === 'internal') return buildRingProfile(gearParams, policy)
    if (kind === 'bevel') return buildBevelProfile(gearParams, policy)
    if (kind === 'worm') return buildWormProfile(gearParams, policy)
    if (kind === 'rack') return geometries.geom2.fromPoints(rackProfile(/** @type {any} */ (gearParams)).outline)
    const gear = /** @type {import('../gear/dimensions.js').GearParams} */ (gearParams)
    const dims = gearDimensions(gear)
    const profile = involuteProfile({ ...gear, ...gearProfileResolution(dims, policy) })
    return geometries.geom2.fromPoints(profile.outline)
  } catch (error) {
    if (error instanceof GearParameterError && !error.message.startsWith(`${op}: `)) {
      const Named = /** @type {new (message: string, code?: unknown) => GearParameterError} */ (error.constructor)
      throw new Named(`${op}: ${error.message}`, /** @type {{ code?: unknown }} */ (error).code)
    }
    throw error
  }
}

/**
 * The ring annulus (TODO/core-043): the rim circle, CCW, with the toothed hole as its inner
 * contour, CW — one `geom2` built from sides, no 2D boolean, so the teeth keep the exact
 * vertices `internalProfile` sampled. The rim takes the same policy-driven segment count
 * as any circle of its radius.
 *
 * @param {Record<string, any>} params Canonical ring params, limits already checked.
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom2}
 */
function buildRingProfile(params, policy) {
  const ringParams = /** @type {import('../gear/internal.js').RingGearParams} */ (params)
  const dims = ringGearDimensions(ringParams)
  const hole = internalProfile({ ...ringParams, ...ringProfileResolution(dims, policy) }).outline
  const rim = geometries.geom2.toPoints(
    primitives.circle({ radius: dims.rimOuterRadiusMm, segments: segmentsFor(dims.rimOuterRadiusMm, policy) })
  )
  /** @type {[Vec2Mm2, Vec2Mm2][]} */
  const sides = []
  for (let i = 0; i < rim.length; i++) sides.push([/** @type {Vec2Mm2} */ (rim[i]), /** @type {Vec2Mm2} */ (rim[(i + 1) % rim.length])])
  for (let i = hole.length - 1; i >= 0; i--) sides.push([hole[i], hole[(i - 1 + hole.length) % hole.length]])
  return geometries.geom2.create(/** @type {any} */ (sides))
}

/**
 * The worm's transverse section (TODO/core-047): `src/core/gear/worm.js`'s outline, at the
 * segment count a circle of the worm's tip radius takes under `policy` — its lands are arcs
 * and its Archimedean flanks bend no tighter than that circle, so the section meets the
 * design's tolerance the way a cylinder of the same size does.
 *
 * @param {Record<string, any>} params Canonical worm-section params, limits already checked.
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom2}
 */
function buildWormProfile(params, policy) {
  const wormParams = /** @type {import('../gear/worm.js').WormParams} */ (params)
  const pointsPerTurn = segmentsFor(wormDimensions(wormParams).tipRadiusMm, policy)
  const { outline } = wormSection({ ...wormParams, pointsPerTurn })
  return geometries.geom2.fromPoints(outline)
}

/**
 * The bevel gear's large-end section (TODO/core-045): `src/core/gear/bevel.js`'s outline,
 * sampled by the same rule as any involute flank — applied to the back-cone virtual gear,
 * whose tooth it is, with the tolerance tightened by `cos δ`. The projection onto the
 * large-end plane stretches the tooth radially by at most `1 / cos δ` and keeps its
 * tangential size, so the section's chordal error stays within the design's tolerance.
 *
 * @param {Record<string, any>} params Canonical bevel-section params, limits already checked.
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom2}
 */
function buildBevelProfile(params, policy) {
  const sectionParams = /** @type {import('../gear/bevel.js').BevelConeParams} */ (params)
  const cone = bevelConeDimensions(sectionParams)
  const cosDelta = Math.cos(degToRad(cone.pitchConeAngleDeg))
  const active = policy ?? LEGACY_POLICY
  const sampling = active.toleranceMm === null ? active : { ...active, toleranceMm: active.toleranceMm * cosDelta }
  return geometries.geom2.fromPoints(bevelProfile({ ...sectionParams, ...gearProfileResolution(cone.virtual, sampling) }).outline)
}

/** @typedef {[number, number]} Vec2Mm2 A 2D point, mm. */

// ## The twisted extrude (TODO/core-042, `docs/decisions/gears.md` Decision 3)
//
// `profile.extrudeLinear`'s `twistDeg`: the helical gear's twist, and the one twist path
// for any profile. Steps are a quality setting derived from the design's resolution
// (`twistStepsFor`), with a policy-independent floor (`minTwistSteps`) an explicit
// `twistSteps` is checked against, and a vertex budget checked before anything is built.

/**
 * The most vertices (profile vertices × slices) one twisted extrude may sample. A spur
 * gear at the registry's caps has ~150 000 profile vertices, extruded once; this lets the
 * same gear twist through a dozen slices while keeping a hostile twist from hanging the
 * kernel worker.
 */
const TWIST_VERTEX_BUDGET = 2_000_000

/**
 * The widest turn per step a sketch's automatic Twist steps allows, in degrees. The
 * resolution's chord tolerance alone gives 11 steps at Normal for 90° (TODO/core-083).
 */
const SKETCH_TWIST_STEP_DEG = 3

/** The share {@link sketchTwistStepDeg} holds its estimate to. */
const SKETCH_TWIST_LOSS_TARGET = 0.02

/**
 * The automatic Twist step for one sketch outline, in degrees (TODO/core-084): the longer
 * and thinner the outline, the shorter the step, because a wall strays from the smooth twist
 * by about `side · step / 16`. The elongation is `q = perimeter² / (4 · area)` (4 for a
 * square, `w/h + h/w + 2` for a rectangle). Never wider than {@link SKETCH_TWIST_STEP_DEG};
 * the step count stays capped by `MAX_TWIST_STEPS`.
 *
 * The estimate, `0.85 · q − 0.7` percent at 3°, was fitted to the volume lost when every wall
 * leaned one way. Since TODO/core-179 none does, and the loss is `step² / 6` whatever the
 * outline (0.05 % at 3°). The rule is kept for the smoothness of long walls, not the volume.
 *
 * @param {Geom2} profile
 * @returns {number} degrees per step
 */
function sketchTwistStepDeg(profile) {
  const area = measurements.measureArea(profile)
  let perimeterMm = 0
  for (const [from, to] of geometries.geom2.toSides(profile)) perimeterMm += Math.hypot(to[0] - from[0], to[1] - from[1])
  if (!(area > 0) || !Number.isFinite(perimeterMm)) return SKETCH_TWIST_STEP_DEG
  const elongation = (perimeterMm * perimeterMm) / (4 * area)
  const lossAtCeiling = Math.max(0.0085 * elongation - 0.007, 0)
  if (lossAtCeiling <= SKETCH_TWIST_LOSS_TARGET) return SKETCH_TWIST_STEP_DEG
  return (SKETCH_TWIST_STEP_DEG * SKETCH_TWIST_LOSS_TARGET) / lossAtCeiling
}

/**
 * Extrude `profile` to `heightMm` with a twist, or as a herringbone chevron.
 *
 * A herringbone is **one** solid (`./twist.js`) over `2 · steps + 1` slices: the profile
 * turns by `twistDeg` up to mid-height and back to 0 at the top. Two mirrored helical
 * halves unioned at mid-height would meet on exactly coincident faces — the classic
 * non-manifold seam — so this never builds them.
 *
 * @param {Geom2} profile
 * @param {number} heightMm
 * @param {Record<string, any>} params `twistDeg`, `twistSteps`, `herringbone`, `grooveMm`
 *   (a relief groove at the chevron's apex, `./groove.js`), and `autoStepDeg` (when
 *   `twistSteps` is absent, the automatic count also turns no more than this per step).
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom3}
 */
function twistedExtrude(profile, heightMm, params, policy) {
  const op = 'profile.extrudeLinear'
  const twistDeg = params.twistDeg ?? 0
  if (typeof twistDeg !== 'number' || !Number.isFinite(twistDeg) || Math.abs(twistDeg) > MAX_TWIST_DEG) {
    throw new Error(`${op}: twistDeg must be a finite number of degrees within ±${MAX_TWIST_DEG}, got ${String(twistDeg)}`)
  }
  const herringbone = params.herringbone ?? false
  if (typeof herringbone !== 'boolean') {
    throw new Error(`${op}: herringbone must be true or false, got ${String(herringbone)}`)
  }
  const grooveMm = params.grooveMm
  if (grooveMm !== undefined) {
    if (!herringbone) throw new Error(`${op}: grooveMm is a herringbone’s relief groove — give herringbone: true too`)
    if (typeof grooveMm !== 'number' || !(grooveMm > 0) || !(grooveMm < heightMm)) {
      throw new Error(`${op}: grooveMm must be a number of millimetres, more than 0 and less than height ${heightMm}, got ${String(grooveMm)}`)
    }
  }
  const explicitSteps = params.twistSteps
  if (
    explicitSteps !== undefined &&
    (typeof explicitSteps !== 'number' || !Number.isInteger(explicitSteps) || explicitSteps < 1 || explicitSteps > MAX_TWIST_STEPS)
  ) {
    throw new Error(`${op}: twistSteps must be a whole number from 1 to ${MAX_TWIST_STEPS}, got ${String(explicitSteps)}`)
  }
  if (twistDeg === 0 && !herringbone) return extrusions.extrudeLinear({ height: heightMm }, profile)

  const twistRad = degToRad(twistDeg)
  const sides = geometries.geom2.toSides(profile)
  let radiusMm = 0
  for (const [point] of sides) radiusMm = Math.max(radiusMm, Math.hypot(point[0], point[1]))
  const runs = herringbone ? 2 : 1
  const verticesFor = (/** @type {number} */ steps) => sides.length * (runs * steps + 1)

  const minimum = minTwistSteps(twistRad, radiusMm)
  if (minimum > MAX_TWIST_STEPS || verticesFor(minimum) > TWIST_VERTEX_BUDGET) {
    throw new Error(
      `${op}: a ${twistDeg.toFixed(3)}° twist at ${radiusMm.toFixed(3)} mm needs at least ${minimum} steps — ` +
        `${verticesFor(minimum)} vertices, past the ${TWIST_VERTEX_BUDGET}-vertex budget; reduce the twist or the profile`
    )
  }
  /** @type {number} */
  let steps
  if (explicitSteps !== undefined) {
    if (explicitSteps < minimum) {
      throw new Error(
        `${op}: twistSteps ${explicitSteps} is too few for a ${twistDeg.toFixed(3)}° twist at ${radiusMm.toFixed(3)} mm — ` +
          `it needs at least ${minimum}, so each step's chord stays within the coarsest resolution's tolerance`
      )
    }
    steps = explicitSteps
  } else {
    const withinBudget = Math.floor((TWIST_VERTEX_BUDGET / sides.length - 1) / runs)
    const byAngle = typeof params.autoStepDeg === 'number' && params.autoStepDeg > 0 ? Math.ceil(Math.abs(twistDeg) / params.autoStepDeg) : 1
    const wanted = Math.min(MAX_TWIST_STEPS, Math.max(twistStepsFor(twistRad, radiusMm, policy), byAngle))
    steps = Math.max(minimum, Math.min(wanted, withinBudget))
  }

  if (!herringbone) return buildTwist(profile, evenTwist(heightMm, twistRad, steps))
  if (grooveMm !== undefined) return groovedHerringbone({ profile, heightMm, grooveMm, twistRad, steps, policy, op })
  const slices = 2 * steps
  return buildTwist(
    profile,
    // 0 at the bottom, the full twist at mid-height (index = steps), 0 again at the top.
    Array.from({ length: slices + 1 }, (_, index) => ({
      zMm: (heightMm * index) / slices,
      turnRad: twistRad * (1 - Math.abs(index - steps) / steps),
    }))
  )
}

/**
 * Extrude `profile` to `heightMm`, turning it once per `leadMm` of height (TODO/core-047):
 * a worm's thread, which turns through as many whole turns as its length holds — past the
 * one turn `twistDeg` allows a gear. The twist is `±2π · height / lead`, CCW going up for a
 * right hand (`../gear/helix.js`'s convention), and its steps are the design's resolution
 * per turn ({@link twistStepsFor} of one turn, so a turn here samples exactly as a one-turn
 * `twistDeg` would), never fewer than Draft's floor. The same vertex budget as
 * `twistedExtrude` holds, checked before anything is built: a lead too fine for its height
 * is refused, and a fine resolution past the budget is sampled down to it.
 *
 * @param {Geom2} profile
 * @param {number} heightMm
 * @param {Record<string, any>} params `leadMm`, `handedness`.
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom3}
 */
function leadExtrude(profile, heightMm, params, policy) {
  const op = 'profile.extrudeLinear'
  for (const name of ['twistDeg', 'twistSteps', 'herringbone', 'grooveMm']) {
    if (params[name] !== undefined) throw new Error(`${op}: leadMm and ${name} cannot be combined — leadMm is the whole twist, one turn per lead`)
  }
  const leadMm = params.leadMm
  if (typeof leadMm !== 'number' || !Number.isFinite(leadMm) || !(leadMm > 0)) {
    throw new Error(`${op}: leadMm must be a finite number of millimetres, more than 0, got ${String(leadMm)}`)
  }
  const handedness = params.handedness ?? 'right'
  if (!HANDEDNESS.includes(handedness)) {
    throw new Error(`${op}: handedness must be ${HANDEDNESS.map((h) => `'${h}'`).join(' or ')}, got ${String(handedness)}`)
  }
  const turns = heightMm / leadMm
  const twistRad = (handedness === 'left' ? -1 : 1) * 2 * Math.PI * turns
  const sides = geometries.geom2.toSides(profile)
  let radiusMm = 0
  for (const [point] of sides) radiusMm = Math.max(radiusMm, Math.hypot(point[0], point[1]))
  const verticesFor = (/** @type {number} */ steps) => sides.length * (steps + 1)

  const minimum = Math.max(1, Math.ceil(turns * minTwistSteps(2 * Math.PI, radiusMm)))
  if (verticesFor(minimum) > TWIST_VERTEX_BUDGET) {
    throw new Error(
      `${op}: ${turns.toFixed(1)} turns at ${radiusMm.toFixed(3)} mm need at least ${minimum} steps — ` +
        `${verticesFor(minimum)} vertices, past the ${TWIST_VERTEX_BUDGET}-vertex budget; lengthen the lead, shorten the height or simplify the profile`
    )
  }
  const withinBudget = Math.floor(TWIST_VERTEX_BUDGET / sides.length - 1)
  const steps = Math.max(minimum, Math.min(Math.ceil(turns * twistStepsFor(2 * Math.PI, radiusMm, policy)), withinBudget))
  // Not `buildTwist`, though a right hand is up to 1.8 % the lighter for it: `./twist.js` says why.
  return extrusions.extrudeLinear({ height: heightMm, twistAngle: twistRad, twistSteps: steps }, profile)
}

// ## The loft to an apex (TODO/core-045, `docs/decisions/gears.md` Decision 3)
//
// `profile.extrudeToApex`: a profile lofted toward a point on its own axis, every outline
// shrinking linearly to it — a bevel gear's teeth, whose flanks are cones through the apex.
// It reuses the slice path (`extrudeFromSlices`, two slices walled vertex for vertex), and
// it builds the bore and the hub **into** the loft, because the obvious alternatives are not
// watertight: a 3D subtract of a bore, or a union of a hub onto the back face, leaves 12-122
// open edges on a 20-80 tooth gear (measured while building this), and a bore cut from the
// profile in 2D first would taper with the teeth. A set screw or nut trap (TODO/core-087)
// hands the loft's walls to `./shaft.js`'s `assembleShaft`, which builds the rest from faces.

const EXTRUDE_TO_APEX_OP = 'profile.extrudeToApex'

/**
 * A circle's sides, CCW, sampled exactly as `profile.circle` / `primitive.cylinder` sample
 * one of the same radius under `policy`.
 *
 * @param {number} radiusMm
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {[Vec2Mm2, Vec2Mm2][]}
 */
function circleSidesMm(radiusMm, policy) {
  const points = /** @type {Vec2Mm2[]} */ (geometries.geom2.toPoints(primitives.circle({ radius: radiusMm, segments: segmentsFor(radiusMm, policy) })))
  return loopSidesMm(points)
}

/**
 * @param {readonly Vec2Mm2[]} points A closed loop.
 * @returns {[Vec2Mm2, Vec2Mm2][]} Its sides, in order.
 */
function loopSidesMm(points) {
  return points.map((point, i) => /** @type {[Vec2Mm2, Vec2Mm2]} */ ([point, points[(i + 1) % points.length]]))
}

/**
 * The same loop, wound the other way: a hole.
 *
 * @param {[Vec2Mm2, Vec2Mm2][]} sides
 * @returns {[Vec2Mm2, Vec2Mm2][]}
 */
function reversedSides(sides) {
  return sides.map(([a, b]) => /** @type {[Vec2Mm2, Vec2Mm2]} */ ([b, a])).reverse()
}

/**
 * A slice from 2D sides placed at height `zMm`. The coordinates are copied, never computed,
 * so two slices built from the same sides share their vertices bit for bit.
 *
 * @param {readonly (readonly [Vec2Mm2, Vec2Mm2])[]} sides
 * @param {number} zMm
 */
function sliceAtMm(sides, zMm) {
  return extrusions.slice.create(sides.map(([a, b]) => [[a[0], a[1], zMm], [b[0], b[1], zMm]]))
}

/**
 * The profile's clear radius about the Z axis — the distance from the origin to its nearest
 * side — or 0 when the origin is not inside it (an even crossing count on the +X ray, the
 * half-open rule, so a vertex on the axis counts once).
 *
 * @param {readonly (readonly [Vec2Mm2, Vec2Mm2])[]} sides
 * @returns {number}
 */
function clearRadiusMm(sides) {
  let crossings = 0
  let nearest = Number.POSITIVE_INFINITY
  for (const [a, b] of sides) {
    if (a[1] > 0 !== b[1] > 0 && a[0] - (a[1] * (b[0] - a[0])) / (b[1] - a[1]) > 0) crossings++
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const lengthSq = dx * dx + dy * dy
    const t = lengthSq > 0 ? Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / lengthSq)) : 0
    nearest = Math.min(nearest, Math.hypot(a[0] + t * dx, a[1] + t * dy))
  }
  return crossings % 2 === 1 ? nearest : 0
}

/**
 * Build `profile.extrudeToApex`. The profile lies in the plane `z = apexDistanceMm`; the apex
 * is the origin. The solid runs `lengthMm` from that plane toward the apex, each outline
 * scaled by `z / apexDistanceMm`, so every side wall lies on a plane through the apex. A
 * `boreMm` hole on the axis keeps its size the whole way; a hub of `hubDiameterMm` stands
 * `hubLengthMm` out beyond the profile's plane, bored too. `boreFit`, `boreAngleDeg`,
 * `dFlatMm` and `keywayMm` reshape the bore (TODO/core-048); `setScrew` (through that hub) and
 * `nutTrap` (in the large end, `'top'` only) are cut too (TODO/core-087), checked against the
 * profile as it narrows toward the apex. `hub` and `lighteningHoles` are refused: the first is
 * `gear.bevel`'s spelling of the two hub params, the second crosses the flanks. One closed
 * solid either way.
 *
 * @param {Geom2} profile
 * @param {Record<string, any>} params
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom3}
 */
function extrudeToApex(profile, params, policy) {
  const op = EXTRUDE_TO_APEX_OP
  const apexMm = requirePositive(params.apexDistanceMm, 'apexDistanceMm', op)
  const lengthMm = requirePositive(params.lengthMm, 'lengthMm', op)
  if (!(lengthMm < apexMm)) {
    throw new Error(`${op}: lengthMm ${lengthMm} must be less than apexDistanceMm ${apexMm} — the loft would reach the apex`)
  }
  const boreMm = requireNonNegative(params.boreMm ?? 0, 'boreMm', op)
  const hubLengthMm = requireNonNegative(params.hubLengthMm ?? 0, 'hubLengthMm', op)
  const hub = hubLengthMm > 0
  const hubDiameterMm = hub ? requirePositive(params.hubDiameterMm, 'hubDiameterMm', op) : 0
  if (hub && !(hubDiameterMm > boreMm)) {
    throw new Error(`${op}: hubDiameterMm ${hubDiameterMm} must be more than boreMm ${boreMm}, or the hub has no wall`)
  }
  if (params.hub !== undefined) {
    throw new Error(`${op}: hub is gear.bevel's param — give this op hubDiameterMm and hubLengthMm`)
  }
  const scale = (apexMm - lengthMm) / apexMm
  const sides = /** @type {[Vec2Mm2, Vec2Mm2][]} */ (geometries.geom2.toSides(profile))
  const featured = hasShaftFeatures(params)
  const clearMm = boreMm > 0 || hub || featured ? clearRadiusMm(sides) : 0
  if ((boreMm > 0 || hub || featured) && !(clearMm > 0)) {
    throw new Error(`${op}: the profile does not surround its apex axis (the origin), so a bore or hub has nothing to sit in`)
  }
  // A D-flat, keyway or fit clearance (TODO/core-048) reshapes the bore's loop; it stays
  // straight through the taper, exactly as the round one does. A set screw or nut trap
  // (TODO/core-087) is checked against the profile narrowing toward the apex, and puts the
  // hub into the plan, since it is cut through or into it.
  const cut = params.setScrew !== undefined || params.nutTrap !== undefined
  const plan = featured
    ? shaftPlan(cut && hub ? { ...params, hub: { diameterMm: hubDiameterMm, lengthMm: hubLengthMm } } : params, {
        op,
        thicknessMm: cut ? lengthMm : lengthMm + hubLengthMm,
        rootRadiusMm: cut ? clearMm * scale : Number.POSITIVE_INFINITY,
        rootMarginMm: 0,
        cone: { topRootRadiusMm: cut ? clearMm : Number.POSITIVE_INFINITY, topRootMarginMm: 0 },
      })
    : null
  const shaped = plan ? plan.bore : null
  const boreReachMm = shaped ? shaped.maxRadiusMm : boreMm / 2
  if (boreMm > 0 || hub) {
    if (boreReachMm >= clearMm * scale) {
      throw new Error(`${op}: boreMm ${boreMm} does not fit inside the profile at the small end (clear diameter ${(2 * clearMm * scale).toFixed(3)} mm)`)
    }
    if (hub && hubDiameterMm / 2 >= clearMm) {
      throw new Error(`${op}: hubDiameterMm ${hubDiameterMm} does not fit inside the profile (clear diameter ${(2 * clearMm).toFixed(3)} mm)`)
    }
  }

  const smallZMm = apexMm - lengthMm
  const scaled = sides.map(([a, b]) => /** @type {[Vec2Mm2, Vec2Mm2]} */ ([[a[0] * scale, a[1] * scale], [b[0] * scale, b[1] * scale]]))

  // A nut trap or set screw (TODO/core-087): the bore must stop at a trap's floor and take the
  // screw's window, so the gear is assembled from its faces as `./shaft.js` builds a spur
  // gear's — the loft's tapered walls, then a straight wall per loop and a flat face per step.
  // `assembleShaft` works from `z = 0`, so the loft is built there and moved out to the apex.
  if (plan && (plan.pocket || plan.setScrew)) {
    const foot = sliceAtMm(scaled, 0)
    const end = sliceAtMm(sides, lengthMm)
    const outer = extrusions.extrudeFromSlices(
      { numberOfSlices: 2, capStart: true, capEnd: true, callback: (/** @type {number} */ _progress, /** @type {number} */ index) => (index === 0 ? foot : end) },
      foot
    )
    return transforms.translate([0, 0, smallZMm], assembleShaft(outer, plan, lengthMm, policy))
  }

  const holeSides = shaped
    ? reversedSides(loopSidesMm(boreLoopMm(shaped, segmentsFor(shaped.radiusMm, policy))))
    : boreMm > 0
      ? reversedSides(circleSidesMm(boreMm / 2, policy))
      : []
  const small = sliceAtMm([...scaled, ...holeSides], smallZMm)
  const large = sliceAtMm([...sides, ...holeSides], apexMm)
  // Two slices walled edge for edge: the profile's sides shrink toward the apex, the bore's
  // stay put, so its wall is a straight cylinder through the taper.
  const body = extrusions.extrudeFromSlices(
    { numberOfSlices: 2, capStart: true, capEnd: !hub, callback: (/** @type {number} */ _progress, /** @type {number} */ index) => (index === 0 ? small : large) },
    small
  )
  if (!hub) return body

  // The hub: the large end's cap becomes the ring between the profile and the hub circle,
  // and a bored cylinder rises from that circle — sharing its vertices with the ring, and the
  // bore's with the loft's, so the three pieces close into one solid with no boolean.
  const hubSides = circleSidesMm(hubDiameterMm / 2, policy)
  const hubFoot = sliceAtMm([...hubSides, ...holeSides], apexMm)
  const hubTop = sliceAtMm([...hubSides, ...holeSides], apexMm + hubLengthMm)
  const hubBody = extrusions.extrudeFromSlices(
    { numberOfSlices: 2, capStart: false, capEnd: true, callback: (/** @type {number} */ _progress, /** @type {number} */ index) => (index === 0 ? hubFoot : hubTop) },
    hubFoot
  )
  const ring = extrusions.slice.toPolygons(sliceAtMm([...sides, ...reversedSides(hubSides)], apexMm))
  return geometries.geom3.create([...geometries.geom3.toPolygons(body), ...ring, ...geometries.geom3.toPolygons(hubBody)])
}

// `profile.extrudeShaft` and `profile.shaftFeature` (TODO/core-048): a gear's hub, D-flat,
// keyway, nut trap, set screw and lightening holes. The params are `src/core/gear/hub.js`'s,
// checked again here — a record can name these ops directly — and the geometry is
// `./shaft.js`'s, which builds the body from its faces rather than by booleans.

/**
 * `profile.extrudeShaft`: `profile.extrudeLinear`'s `height` (and twist), plus the shaft
 * features, as one closed solid from `z = 0`, any hub standing beyond that range.
 *
 * @param {Geom2} profile Unbored, surrounding the origin.
 * @param {Record<string, any>} params
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom3}
 */
function extrudeShaft(profile, params, policy) {
  const op = 'profile.extrudeShaft'
  const heightMm = requirePositive(params.height, 'height', op)
  const clearMm = clearRadiusMm(/** @type {[Vec2Mm2, Vec2Mm2][]} */ (geometries.geom2.toSides(profile)))
  if (!(clearMm > 0)) throw new Error(`${op}: the profile does not surround its axis (the origin), so a shaft has nothing to sit in`)
  const plan = shaftPlan(params, { op, thicknessMm: heightMm, rootRadiusMm: clearMm, rootMarginMm: 0 })
  // `grooveMm` counts, so a groove without a herringbone is refused rather than dropped.
  const twisted = ['twistDeg', 'twistSteps', 'herringbone', 'grooveMm'].some((name) => params[name] !== undefined)
  const body = twisted ? twistedExtrude(profile, heightMm, params, policy) : extrusions.extrudeLinear({ height: heightMm }, profile)
  return assembleShaft(body, plan, heightMm, policy)
}

/**
 * `profile.shaftFeature`: one feature's own solid (`piece`), for a gear `thicknessMm` tall
 * whose body starts at `baseMm` (default: centred on Z = 0, as the recipes place a gear).
 *
 * @param {Record<string, any>} params
 * @param {import('./tessellation.js').TessellationPolicy | undefined} policy
 * @returns {Geom3}
 */
function buildShaftFeature(params, policy) {
  const op = 'profile.shaftFeature'
  const thicknessMm = requirePositive(params.thicknessMm, 'thicknessMm', op)
  const baseMm = params.baseMm ?? -thicknessMm / 2
  if (!Number.isFinite(baseMm)) throw new Error(`${op}: baseMm must be a finite number of millimetres, got ${String(baseMm)}`)
  // No profile here, so no root circle: only the features' own consistency is checked.
  const plan = shaftPlan(params, { op, thicknessMm, rootRadiusMm: Number.POSITIVE_INFINITY, rootMarginMm: 0 })
  return shaftFeature(params.piece, plan, { baseMm, thicknessMm }, policy)
}

/** The axes a Cube's rounded edges may run along (`TODO/core-080`). */
const ROUND_AXES = Object.freeze(/** @type {const} */ (['x', 'y', 'z']))

/** @typedef {typeof ROUND_AXES[number]} RoundAxis */
/** @typedef {import('@jscad/modeling').maths.mat4.Mat4} Mat4 */

/**
 * For each `roundAxis`, the world axis indices of the profile's local X and Y (the two sides
 * **across** the axis, in right-handed order) and of its local Z (the side **along** it), and
 * the matrix that carries the profile's frame onto the world. Each matrix is a cyclic
 * permutation of the axes, a proper rotation (determinant +1), so a face's winding — and so
 * its outward normal — survives it, and every coordinate lands exactly, with no trig rounding
 * to push the bounding box off `size`. Column-major, as `@jscad/modeling`'s `mat4` is.
 *
 * @type {Readonly<Record<RoundAxis, { across: readonly [number, number], along: number, frame: Mat4 }>>}
 */
const ROUND_AXIS_FRAMES = Object.freeze({
  z: Object.freeze({ across: /** @type {const} */ ([0, 1]), along: 2, frame: /** @type {Mat4} */ ([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }),
  // Local X → world Y, local Y → world Z, local Z → world X.
  x: Object.freeze({ across: /** @type {const} */ ([1, 2]), along: 0, frame: /** @type {Mat4} */ ([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1]) }),
  // Local X → world Z, local Y → world X, local Z → world Y.
  y: Object.freeze({ across: /** @type {const} */ ([2, 0]), along: 1, frame: /** @type {Mat4} */ ([0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]) }),
})

/**
 * @param {unknown} value
 * @param {string} op
 * @returns {RoundAxis}
 */
function requireRoundAxis(value, op) {
  if (typeof value === 'string' && /** @type {readonly string[]} */ (ROUND_AXES).includes(value)) {
    return /** @type {RoundAxis} */ (value)
  }
  throw new Error(`${op}: roundAxis must be one of ${ROUND_AXES.map((axis) => `'${axis}'`).join(', ')}, got ${JSON.stringify(value)}`)
}

/**
 * A box with the four edges that run along `roundAxis` rounded (`TODO/core-080`) — what
 * jscad1's `CAG.roundedRectangle(...).extrude()` built, with the bounding box still exactly
 * `size` on world axes and centred on `center`.
 *
 * Built as the rounded rectangle of the two sides across the axis, extruded along local Z
 * by the side along it, re-centred (`extrudeLinear` builds up from `z = 0`), then turned onto
 * the axis by {@link ROUND_AXIS_FRAMES}. Only the two cross sides bound the radius: a
 * 50 × 50 × 0.7 plate takes r 8 about Z.
 *
 * @param {[number, number, number]} sizeMm
 * @param {[number, number, number]} centerMm
 * @param {number} roundRadiusMm Positive.
 * @param {RoundAxis} roundAxis
 * @param {number | null} segments An explicit full-circle count, or `null` for the policy's.
 * @param {Readonly<import('./tessellation.js').TessellationPolicy> | undefined} policy
 * @returns {Geom3}
 */
function roundedCuboid(sizeMm, centerMm, roundRadiusMm, roundAxis, segments, policy) {
  const op = 'primitive.cuboid'
  const { across, along, frame } = ROUND_AXIS_FRAMES[roundAxis]
  const width = sizeMm[across[0]]
  const length = sizeMm[across[1]]
  const depth = sizeMm[along]
  assertCornerRadiusFits(roundRadiusMm, Math.min(width, length), 'roundRadius', op)
  const profile = primitives.roundedRectangle({
    size: [width, length],
    roundRadius: roundRadiusMm,
    // A full circle's count at the corner radius, a quarter per corner — the same policy
    // `profile.roundedRectangle` follows, so both are multiples of 4.
    segments: segments ?? segmentsFor(roundRadiusMm, policy),
  })
  const prism = transforms.translate([0, 0, -depth / 2], extrusions.extrudeLinear({ height: depth }, profile))
  return transforms.translate(centerMm, transforms.transform(frame, prism))
}

/**
 * `transform.rotate`'s `pivot` value for "about this body's own centre, as evaluated"
 * (`TODO/core-118`). The only value `pivot` may take.
 */
export const BODY_PIVOT = 'body'

/**
 * The op catalogue.
 *
 * @type {Readonly<Record<string, RegistryEntry>>}
 */
export const registry = Object.freeze({
  // `roundRadius` / `roundAxis` (TODO/core-080): jscad1's `Parts.RoundedCube`, as a Cube
  // option rather than its own op. Absent, or a radius of 0, is exactly the sharp cube.
  'primitive.cuboid': native(
    0,
    ({ params, policy }) => {
      const op = 'primitive.cuboid'
      /** @type {[number, number, number]} */
      const size = [
        requirePositive(params.size?.[0], 'size[0]', op),
        requirePositive(params.size?.[1], 'size[1]', op),
        requirePositive(params.size?.[2], 'size[2]', op),
      ]
      /** @type {[number, number, number]} */
      const center = params.center ?? [0, 0, 0]
      const roundAxis = requireRoundAxis(params.roundAxis ?? 'z', op)
      const roundRadius = requireNonNegative(params.roundRadius ?? 0, 'roundRadius', op)
      if (roundRadius === 0) return primitives.cuboid({ size, center })
      return roundedCuboid(size, center, roundRadius, roundAxis, requireSegments(params.segments, op), policy)
    },
    { label: 'Cube', defaults: { size: [40, 40, 40] } }
  ),

  'primitive.cylinder': native(
    0,
    ({ params, policy }) => {
      const radius = requirePositive(params.diameter, 'diameter', 'primitive.cylinder') / 2
      return primitives.cylinder({
        radius,
        height: requirePositive(params.height, 'height', 'primitive.cylinder'),
        segments: requireSegments(params.segments, 'primitive.cylinder') ?? segmentsFor(radius, policy),
        center: params.center ?? [0, 0, 0],
      })
    },
    { label: 'Cylinder', defaults: { diameter: 40, height: 50 } }
  ),

  // `@jscad/modeling` has no `cone` primitive either, and this is the same
  // composition situation `primitive.hexagon` below documents: the cone family is
  // reachable from `cylinderElliptic`, whose real V3 signature (confirmed by
  // reading node_modules, not from memory) is
  // `{ height, startRadius: [x, y], endRadius: [x, y], startAngle, endAngle,
  // segments, center }` — *not* the `radiusEnd` a cylinder-with-a-taper guess
  // would reach for. A point-topped cone is `endRadius: [0, 0]`; leaving
  // `topDiameter` set instead gives the truncated cone (frustum) a CAD user
  // expects the same row to produce, so it is one op with an optional param
  // rather than two near-identical registry entries.
  'primitive.cone': native(
    0,
    ({ params, policy }) => {
      const baseRadius = requirePositive(params.diameter, 'diameter', 'primitive.cone') / 2
      const topRadius =
        params.topDiameter === undefined || params.topDiameter === null
          ? 0
          : requireNonNegative(params.topDiameter, 'topDiameter', 'primitive.cone') / 2
      return primitives.cylinderElliptic({
        height: requirePositive(params.height, 'height', 'primitive.cone'),
        startRadius: [baseRadius, baseRadius],
        endRadius: [topRadius, topRadius],
        segments:
          requireSegments(params.segments, 'primitive.cone') ?? segmentsFor(Math.max(baseRadius, topRadius), policy),
        center: params.center ?? [0, 0, 0],
      })
    },
    { label: 'Cone', defaults: { diameter: 40, height: 50 } }
  ),

  // `@jscad/modeling` has no `hexagon` primitive. jscad-utils' `Parts.Hexagon` was a
  // 6-point CAG extruded to height, with a vertex on +X and flats at r*sqrt(3)/2 —
  // which is exactly a 6-segment cylinder in V3, phase included. Verified against V1
  // output in hardware.bolt.spec.js rather than assumed.
  'primitive.hexagon': native(
    0,
    ({ params }) =>
      primitives.cylinder({
        radius: requirePositive(params.diameter, 'diameter', 'primitive.hexagon') / 2,
        height: requirePositive(params.height, 'height', 'primitive.hexagon'),
        segments: 6,
        center: params.center ?? [0, 0, 0],
      }),
    { label: 'Hexagon', defaults: { diameter: 40, height: 20 } }
  ),

  // `@jscad/modeling` *does* export `triangle`, but it is a **2D** primitive — it
  // returns a `geom2` (a `sides` array), not the `geom3` every other entry here
  // produces and the only thing the mesh bridge can render. §6's "Triangle" base
  // creation row is a solid, so this composes the 2D triangle with
  // `extrusions.extrudeLinear`, exactly the CAG-extruded-to-height shape V1 used.
  // The 2D triangle is also built in the +X/+Y quadrant with a vertex at the
  // origin, unlike every other primitive here, so the prism is re-centred on its
  // own bounding box afterwards — otherwise a dropped triangle would land beside
  // the pointer rather than under it.
  'primitive.triangle': native(
    0,
    ({ params }) => {
      const sides = params.sides ?? [40, 40, 40]
      const profile = primitives.triangle({
        type: 'SSS',
        values: [
          requirePositive(sides[0], 'sides[0]', 'primitive.triangle'),
          requirePositive(sides[1], 'sides[1]', 'primitive.triangle'),
          requirePositive(sides[2], 'sides[2]', 'primitive.triangle'),
        ],
      })
      const prism = extrusions.extrudeLinear(
        { height: requirePositive(params.height, 'height', 'primitive.triangle') },
        profile
      )
      const [min, max] = measurements.measureBoundingBox(prism)
      const center = params.center ?? [0, 0, 0]
      return transforms.translate(
        [
          center[0] - (min[0] + max[0]) / 2,
          center[1] - (min[1] + max[1]) / 2,
          center[2] - (min[2] + max[2]) / 2,
        ],
        prism
      )
    },
    { label: 'Triangle', defaults: { sides: [45, 45, 45], height: 30 } }
  ),

  // No `tube` primitive upstream, and no extruded-ring helper either
  // (`extrudeRectangular` thickens a path outward, which is a different shape and
  // gets the wall thickness wrong on the inside). A tube is therefore the boolean
  // it has always been: the bore subtracted from the outer cylinder. The two end
  // caps are deliberately coplanar — checked against the kernel rather than
  // assumed, and V3's subtract handles them exactly (identical polygon count and
  // volume to an epsilon-lengthened bore), so no fudge factor is introduced.
  'primitive.tube': native(
    0,
    ({ params, policy }) => {
      const op = 'primitive.tube'
      const outerRadius = requirePositive(params.diameter, 'diameter', op) / 2
      const innerRadius = requirePositive(params.innerDiameter, 'innerDiameter', op) / 2
      if (innerRadius >= outerRadius) {
        throw new Error(
          `${op}: innerDiameter must be smaller than diameter, got ` +
            `${params.innerDiameter} against ${params.diameter}`
        )
      }
      const height = requirePositive(params.height, 'height', op)
      // One count for both walls, taken from the outer: the bore and the outside keep
      // matching vertices, as they always have.
      const segments = requireSegments(params.segments, op) ?? segmentsFor(outerRadius, policy)
      const center = params.center ?? [0, 0, 0]
      return booleans.subtract(
        primitives.cylinder({ radius: outerRadius, height, segments, center }),
        primitives.cylinder({ radius: innerRadius, height, segments, center })
      )
    },
    { label: 'Tube', defaults: { diameter: 40, innerDiameter: 26, height: 50 } }
  ),

  'primitive.sketch': native(0, ({ params, policy }) => buildSketch(params, policy), {
    label: 'Sketch',
    defaults: SKETCH_GHOST_DEFAULTS,
    editor: 'sketch',
  }),

  'primitive.sphere': native(
    0,
    ({ params, policy }) => {
      const radius = requirePositive(params.diameter, 'diameter', 'primitive.sphere') / 2
      return primitives.sphere({
        radius,
        segments: requireSegments(params.segments, 'primitive.sphere') ?? segmentsFor(radius, policy),
        center: params.center ?? [0, 0, 0],
      })
    },
    { label: 'Sphere', defaults: { diameter: 40 } }
  ),

  // ## The 2D profile layer (TODO/core-012)
  //
  // Two ops that deal in `geom2`, not `geom3`. They exist because §6's Kit-part rows
  // (Board, BoardFrame) are *composite* — a recipe expands into other registry ops
  // and builds nothing itself — and a rounded-rectangle slab has no expansion in
  // terms of the 3D vocabulary above. `primitive.triangle` faced the same
  // profile-then-extrude shape and solved it inside one native entry; that works for
  // a single primitive but not for BoardFrame, which has to subtract two profiles
  // **while they are still 2D** (see recipes/kit.boardFrame.js for why that ordering
  // is load-bearing). Splitting the profile and the extrude into two ops is what lets
  // `boolean.subtract` — already polymorphic over geom2/geom3 upstream — sit between
  // them as a plain record.
  //
  // They are deliberately **not** named `primitive.*`. `src/core/library.js` builds
  // the Library panel by filtering registry keys on that prefix and requires `ui`
  // metadata on every match, so a `primitive.roundedRectangle` would either break
  // that build or offer a flat `geom2` as a draggable body. A `profile.*` op is an
  // intermediate value, never a placeable one.
  'profile.roundedRectangle': native(0, ({ params, policy }) => {
    const op = 'profile.roundedRectangle'
    const size = params.size ?? []
    const width = requirePositive(size[0], 'size[0]', op)
    const length = requirePositive(size[1], 'size[1]', op)
    const roundRadius = requireNonNegative(params.roundRadius ?? 0, 'roundRadius', op)
    assertCornerRadiusFits(roundRadius, Math.min(width, length), 'roundRadius', op)
    return primitives.roundedRectangle({
      size: [width, length],
      roundRadius,
      // A full circle's count at the corner radius; `roundedRectangle` spends a quarter
      // of it on each corner, which is why every count is a multiple of 4.
      segments: requireSegments(params.segments, op) ?? segmentsFor(roundRadius, policy),
      center: params.center ?? [0, 0],
    })
  }),

  // Extrudes a 2D profile up from `z = 0` to `z = height`, exactly as V1's
  // `CAG.extrude({ offset: [0, 0, thickness] })` did. The result is *not* re-centred
  // here: a recipe that wants the registry's usual centred-on-`center` convention
  // emits its own `transform.translate`, which keeps that placement visible in the
  // expansion the way `hardware.bolt.js` argues for.
  //
  // `twistDeg` / `twistSteps` / `herringbone` (TODO/core-042) twist it about Z as it goes
  // up — the helical and herringbone gears' only geometry; `grooveMm` (TODO/core-062)
  // relieves a herringbone's apex. Without them the call is
  // exactly the untwisted one it always was. See `twistedExtrude`. `leadMm` / `handedness`
  // (TODO/core-047) twist it once per lead, as many turns as the height holds — the worm's
  // thread. See `leadExtrude`.
  'profile.extrudeLinear': native(1, ({ params, inputs, policy }) => {
    const op = 'profile.extrudeLinear'
    // `BuildArgs.inputs` is typed as solids because every other op consumes solids;
    // this is the one op whose operand is a profile, so it narrows here.
    const profile = /** @type {Geom2} */ (/** @type {unknown} */ (inputs[0]))
    if (!geometries.geom2.isA(profile)) {
      // Upstream `extrudeLinear` returns anything that is neither a geom2 nor a
      // path2 *unchanged*, so without this the op would silently pass a solid
      // through and the mistake would surface as wrong geometry much later.
      throw new Error(`${op}: operand must be a 2D profile (geom2), got ${describeGeometry(profile)}`)
    }
    const heightMm = requirePositive(params.height, 'height', op)
    if (params.leadMm !== undefined) return leadExtrude(profile, heightMm, params, policy)
    if (params.handedness !== undefined) {
      throw new Error(`${op}: handedness is the hand of a leadMm twist — give leadMm too, or sign twistDeg instead`)
    }
    if (['twistDeg', 'twistSteps', 'herringbone', 'grooveMm'].every((name) => params[name] === undefined)) {
      return extrusions.extrudeLinear({ height: heightMm }, profile)
    }
    return twistedExtrude(profile, heightMm, params, policy)
  }),

  // A circle as a `geom2` (TODO/core-041): the bore `gear.spur` cuts from its profile in
  // 2D, before the extrude — see that recipe's module doc for why. Same segment rule as
  // `primitive.cylinder`, so a hole and a cylinder of one diameter share their vertices.
  'profile.circle': native(0, ({ params, policy }) => {
    const op = 'profile.circle'
    const radius = requirePositive(params.diameter, 'diameter', op) / 2
    return primitives.circle({
      radius,
      segments: requireSegments(params.segments, op) ?? segmentsFor(radius, policy),
      center: params.center ?? [0, 0],
    })
  }),

  // The involute spur outline (TODO/core-041): a `profile.*` op like the two above — an
  // intermediate `geom2`, never a Library row — which `gear.spur` extrudes. Named
  // `profile.gear` per `docs/decisions/gears.md` Decision 3 (the TODO's `gear.profile`
  // would put an intermediate in the `gear.` Library namespace and outside
  // `userPart.js`'s allowed prefixes).
  'profile.gear': native(0, ({ params, policy }) => buildGearProfile(params, policy)),

  // A profile lofted toward an apex on its axis (TODO/core-045): the bevel gear's body, with
  // its bore and hub built in — see `extrudeToApex`. Like `profile.extrudeLinear`, it takes
  // a `geom2` operand and is a recipe's step, never a Library row.
  'profile.extrudeToApex': native(1, ({ params, inputs, policy }) => {
    const profile = /** @type {Geom2} */ (/** @type {unknown} */ (inputs[0]))
    if (!geometries.geom2.isA(profile)) {
      throw new Error(`${EXTRUDE_TO_APEX_OP}: operand must be a 2D profile (geom2), got ${describeGeometry(profile)}`)
    }
    return extrudeToApex(profile, params, policy)
  }),

  // TODO/render-002: `jscad-utils`' `label()` — a string as a thin extruded body.
  // A native op taking `center` like a primitive, so the Library places it by the same
  // `restingCenter` arithmetic. See text.js for why this is not `profile.extrudeLinear`.
  'text.label': native(0, ({ params }) => label(params), {
    label: 'Text',
    defaults: { text: 'Label', size: 10, strokeWidth: 1.5, height: 2 },
  }),

  // ## A transform preserves what it is handed (TODO/core-024)
  //
  // Both `transform.*` ops map their geometry function over a group's parts and
  // holes rather than collapsing it first, so **a bolt you moved is still a
  // bolt**: its `head`, `thread` and `tap` are still addressable afterwards.
  //
  // This is not a convenience. Every composite a user places commits a trailing
  // `transform.translate` to put it where they dropped it (`src/core/library.js`'s
  // `recordsForDrop`), and the gizmo commits another every time they drag it — so
  // before this, no composite a user could actually *see* had any parts left to
  // name, and `boolean.subtract(shell, { id: bolt, pieces: 'tap' })` had nothing to
  // resolve against. It also matches V1, whose `Group.translate` mapped over parts,
  // which is why `bolt.combine('tap')` works after a `.snap()` in the real corpus.
  //
  // They are `rawOperands` (to see the group at all) but **not** `subPartOperands`
  // — see `wholeGroupNative`.
  // A gear's extrusion with its shaft and hub features, and one feature alone
  // (TODO/core-048). Recipe steps like the two above, never Library rows.
  'profile.extrudeShaft': native(1, ({ params, inputs, policy }) => {
    const profile = /** @type {Geom2} */ (/** @type {unknown} */ (inputs[0]))
    if (!geometries.geom2.isA(profile)) {
      throw new Error(`profile.extrudeShaft: operand must be a 2D profile (geom2), got ${describeGeometry(profile)}`)
    }
    return extrudeShaft(profile, params, policy)
  }),
  'profile.shaftFeature': native(0, ({ params, policy }) => buildShaftFeature(params, policy)),

  'transform.translate': wholeGroupNative(1, ({ params, inputs }) =>
    mapGeometry(soleOperand(inputs).value, (geometry) =>
      transforms.translate(/** @type {Vec3Mm} */ (params.vector), geometry)
    )
  ),

  // Degrees in `params`, radians here — this module is the single place that
  // conversion happens (see the unit-boundary note at the top of the file), so
  // no component and no recipe ever handles a radian.
  //
  // `center` is what makes this usable as a *gizmo* rotate rather than a bare
  // kernel call: `transforms.rotate` turns about the world origin, so rotating a
  // body sitting 300 mm out would fling it across the scene instead of turning
  // it on the spot. Translating to the centre, rotating, and translating back is
  // the transform a user means when they drag a rotate ring.
  //
  // `pivot: 'body'` (`TODO/core-118`) makes that centre the operand's own
  // bounding-box centre *as this step is evaluated* — so a body whose centre is
  // bound to a project variable turns on the spot wherever the variable puts it.
  // `center` is then not read (`transform.js` still writes the centre the body had
  // when the turn was made, for a reader that predates the marker). Without the
  // marker nothing changes: an explicit `center`, else the world origin, which the
  // recipes' own turns rely on.
  'transform.rotate': wholeGroupNative(1, ({ params, inputs }) => {
    const op = 'transform.rotate'
    const angles = params.angles ?? [0, 0, 0]
    if (!Array.isArray(angles) || angles.length !== 3 || !angles.every(Number.isFinite)) {
      throw new Error(`${op}: angles must be three finite degree values, got ${JSON.stringify(angles)}`)
    }
    if (params.pivot !== undefined && params.pivot !== BODY_PIVOT) {
      throw new Error(`${op}: pivot must be "${BODY_PIVOT}" when given, got ${JSON.stringify(params.pivot)}`)
    }
    const source = soleOperand(inputs).value
    const center = params.pivot === BODY_PIVOT ? boxCenterOf(source) : params.center ?? [0, 0, 0]
    if (!Array.isArray(center) || center.length !== 3 || !center.every(Number.isFinite)) {
      throw new Error(`${op}: center must be three finite millimetre values`)
    }
    // One transform, applied to every part — a turn about the *group's* centre,
    // not each part turning about its own. See `mapGeometry`.
    return mapGeometry(source, (geometry) => {
      const turned = transforms.rotate(
        [degToRad(angles[0]), degToRad(angles[1]), degToRad(angles[2])],
        transforms.translate(
          /** @type {Vec3Mm} */ ([-center[0], -center[1], -center[2]]),
          geometry
        )
      )
      return transforms.translate(/** @type {Vec3Mm} */ (center), turned)
    })
  }),

  // ## Mirror makes a second body; it does not edit the first (TODO/core-028)
  //
  // The geometry is `group.js`'s `mirror` — a reflection across the axis-aligned
  // plane through `params.pointMm` (default: the body's own bounding-box centre),
  // whose normal is `params.axis`. `wholeGroupNative` for the reason the two
  // transforms above give: a mirrored bolt must still be a bolt, and honouring a
  // `pieces` address would silently drop the parts it did not name.
  //
  // **The document semantics are the real decision, and they need nothing from
  // this entry.** Every surveyed real use (`cableTie2 = cableTie.mirrorY()`) keeps
  // the original and gains a reflected copy — creation-shaped, two independent
  // bodies afterwards. `modify.*`/`transform.*` are the nearest precedent and the
  // *wrong* one: their callers append with `supersedes`, which continues the
  // operand's lineage so the original stops being reported. A mirror record is
  // appended with **`target` and neither `supersedes` nor `consumes`**:
  //
  //   { id, op: 'transform.mirror', name, target: document.currentIdOf(source),
  //     params: { axis, pointMm?, rotation? } }
  //
  // and `document.js`'s `append` already makes any record without those two fields
  // its own new lineage root — the same default every primitive and a `consumes`-
  // bearing boolean rely on. So `operandCount: 1` alone suffices and **no registry
  // marker was added**, deliberately:
  //
  // - `target` *is* the "read another body's current geometry" reference. It goes
  //   through the fold's own operand resolution, the deleted-body guard in
  //   `append`, `dependents.js`'s impact check and `referencedIdsOf` — a
  //   `params.sourceId` would bypass all four and hand `build` nothing to reflect.
  // - Lineage is chosen by whoever *writes* the record (`supersedes`/`consumes` are
  //   record fields the kernel fold never reads), so a marker here would be read by
  //   nothing that decides it. `operandCount` already answers the one question the
  //   registry is asked about operands — is the tool enabled for this selection —
  //   and the answer for Mirror is "exactly one", same as Enlarge.
  // - The copy is a **snapshot**: `target` names the source's terminal *at commit
  //   time*, so moving the original afterwards does not drag the copy with it —
  //   V1's `mirrorY()` returned a new, unlinked solid too.
  //
  // `params.rotation`, if present, is not read here — like a transform record's, it
  // is state carried for `document.js`'s `Body.rotationDeg`. A command that mirrors
  // a turned body should set it to `group.js`'s `mirrorRotationDeg(source's
  // rotationDeg, axis)`, or the copy's dimension lines measure its shadow.
  'transform.mirror': wholeGroupNative(1, ({ params, inputs }) =>
    mirror(soleOperand(inputs).value, params.axis, params.pointMm)
  ),

  // ## A colour override changes nothing about the geometry (TODO/data-005)
  //
  // `src/core/document.js`'s `setColorOverride` appends this record the same way
  // `transform.translate`/`rotate` append theirs — `target`/`supersedes` both set
  // to the lineage's current terminal, unnamed (see `src/core/transform.js`'s "Why
  // transform records are unnamed") — but unlike a transform it does not move
  // anything: `colorOverride`/`colorAlpha`/`subPart` are metadata the kernel fold
  // is deliberately incurious about, exactly as it already is about `hidden` and
  // `color`. `wholeGroupNative` is still the right shape rather than plain
  // `native`: a `native` entry would flatten a composite's `Group` to a solid via
  // `combine()` on the way in, discarding the very part breakdown a per-part
  // override needs `Body.geometry` to still have afterwards. So the operand
  // arrives and leaves whole, byte-identical — the override lives entirely on the
  // record, for `document.js`'s `bodies()` to read back, not on the geometry.
  'style.recolor': wholeGroupNative(1, ({ inputs }) => soleOperand(inputs).value),

  // ## Renaming a body (TODO/core-038)
  //
  // The same shape and reasoning as `style.recolor` above: the operand arrives and leaves
  // whole and the new name lives on the record (`params.name`), for `document.js`'s
  // `bodies()` and `displayNameOf` to read back. Not `record.name` — a named record would
  // join the scene group as a second part.
  'style.rename': wholeGroupNative(1, ({ inputs }) => soleOperand(inputs).value),

  // ## A linked Repeat (TODO/core-061)
  //
  // Registered so a document line naming it is a known op (an older build drops it with the
  // unknown-op warning; this one loads it), but deliberately with no `ui`: it is never a Library
  // or toolbar row, and `TODO/ui-069` owns the trigger. It is not built here: a repeat replays
  // another body's *records*, which only the document fold has, so `src/core/document.js` folds
  // it through `src/core/repeat.js` — which runs each member's steps through this same kernel's
  // `evaluate`. A direct build is a bug and says so.
  'pattern.repeat': Object.freeze({
    kind: 'native',
    operandCount: 0,
    build: () => {
      throw new Error('pattern.repeat is folded by the document (src/core/repeat.js) — it has no standalone build')
    },
  }),

  // ## Removing one part from a placed group (TODO/ui-051)
  //
  // `src/core/document.js`'s `removePart` appends this over the body's current
  // terminal (`target`/`supersedes`, unnamed — the body survives, its lineage just
  // continues), exactly as a recolour or a transform does. Unlike those it really
  // changes the geometry: the group comes back without `params.part`, so every
  // consumer (bounds, export, a later boolean, the parts list) sees the same thing
  // with no special case. `wholeGroupNative` for the reason `style.recolor` above
  // gives — a plain `native` entry would flatten the group before it arrived, and
  // there would be no part left to take out. Validation lives in `group.js`'s
  // `removePart`.
  'group.removePart': wholeGroupNative(1, ({ params, inputs }) =>
    removePart(soleOperand(inputs).value, params.part)
  ),

  // ## Marking a part hidden by default, or shown (TODO/ui-093)
  //
  // `src/core/document.js`'s `setPartHidden` appends this over the body's current terminal,
  // unnamed, as `group.removePart` above is. Only the group's `names` change; the part stays
  // addressable. An absent part leaves the value unchanged (a later parameter change must not
  // break a row over a display choice). `wholeGroupNative` for `removePart`'s reason.
  'group.setPartHidden': wholeGroupNative(1, ({ params, inputs }) =>
    setPartHidden(soleOperand(inputs).value, params.part, params.hidden)
  ),

  // ## Renaming a part of a group (TODO/ui-094)
  //
  // `src/core/document.js`'s `renamePart` appends this over the body's current terminal, unnamed,
  // as `group.setPartHidden` above is. The part keeps its solid, colour, meta and place; only the
  // key changes. An absent part or a taken name leaves the value unchanged (a later change must
  // not break a row over a name). `wholeGroupNative` for `removePart`'s reason.
  'group.renamePart': wholeGroupNative(1, ({ params, inputs }) =>
    renamePart(soleOperand(inputs).value, params.part, params.to)
  ),

  // ## The three booleans, and why they may name a composite's parts
  //
  // All three are `subPartNative` (TODO/core-024): an operand may arrive as
  // `{ id, pieces }`, and the fold hands `build` the union of just those named
  // parts — still one flat solid, so nothing below changes. The decision and the
  // corpus evidence behind it live on `subPartNative` itself; what matters here is
  // that it is the *family* rule, not a `subtract`-only special case, because the
  // real call sites union port clearances as readily as they subtract tap holes.
  //
  // ### `params.keepParts`: a boolean on part of a group keeps the other parts (TODO/FIND-ai-041)
  //
  // Without it, a base addressed as `{ id: group, pieces: 'Base' }` is flattened to just
  // Base and the result is one solid: the group's Pin is gone. With `keepParts: true` the
  // result is the base group with each named part cut (or intersected) on its own and every
  // other part, hole, colour and name untouched. A union keeping parts names one part, which
  // the other operands join. An opt-in flag rather than a new default, so a saved document's
  // boolean evaluates exactly as it did; the AI `operate` tool writes it whenever the base
  // names parts. It is refused, by name, on a base that names no parts.
  //
  // ### Faces within 0.01 mm count as flush (TODO/FIND-core-111)
  //
  // Each operand after the base is snapped to it first (`flush.js`): a face that misses a
  // parallel base face by under `FLUSH_TOLERANCE_MM`, and would leave a thin artifact, is moved
  // onto it: a Subtract cuts through instead of leaving a skin as thin as the miss, a Union lays
  // a hairline step level (a hairline gap stays), and an Intersect of a hairline sliver is empty.
  // Only derived geometry changes, never the record.
  // A built-in recipe's own `boolean.*` records get `exactBooleans` from the fold (index.js), and
  // splits and groups call `booleans.*` directly, so all of those keep the exact kernel answer.
  'boolean.union': subPartNative('2+', ({ inputs, params, base, exactBooleans }) =>
    keepingParts('boolean.union', params, base, inputs, exactBooleans, (part, others) => booleans.union(part, ...others)) ??
      booleans.union(exactBooleans === true ? inputs : flushOperands('union', inputs))
  ),

  'boolean.subtract': subPartNative('2+', ({ inputs, params, base, exactBooleans }) =>
    keepingParts('boolean.subtract', params, base, inputs, exactBooleans, (part, others) => booleans.subtract(part, ...others)) ??
      booleans.subtract(exactBooleans === true ? inputs : flushOperands('subtract', inputs))
  ),

  // The third of §6's Operation rows (TODO/ui-014). `subtract` and `intersect`
  // are both order-dependent in the same way — `inputs[0]` is the base, and the
  // fold puts `target` there before any `operands` (see `index.js`'s
  // `inputRefs`) — which is what lets the Operations toolbar map "first
  // selected" onto "base" without the document layer knowing about selection.
  'boolean.intersect': subPartNative('2+', ({ inputs, params, base, exactBooleans }) =>
    keepingParts('boolean.intersect', params, base, inputs, exactBooleans, (part, others) => booleans.intersect(part, ...others)) ??
      booleans.intersect(exactBooleans === true ? inputs : flushOperands('intersect', inputs))
  ),

  // The fourth Operations-toolbar button (TODO/ui-015), placed beside the booleans
  // rather than beside `group.snap`/`group.align` below despite the shared `group.`
  // prefix: its *shape* matches the booleans exactly — `2+` operands, each already
  // flattened to a plain `Geom3` by the fold before `build` ever sees it — while
  // `group.snap`/`align`'s `rawOperands` machinery (un-combined `ResolvedOperand`s,
  // so a bolt can be snapped by its head alone) is irrelevant here.
  //
  // Unlike a boolean, nothing is discarded: every operand becomes its own named
  // part of a new Group, addressable later (TODO/ui-016) rather than merged away.
  // `params.names` supplies one display name per operand, in the same order as
  // `inputs` — the toolbar builds that array from each operand's current body name
  // (`OperationsToolbar.vue`'s `run()`), so a grouped part reads as "Cube 1" rather
  // than an opaque record id once `ui-016` surfaces a per-part breadcrumb.
  //
  // Deliberately **not** `rawOperands`: a composite operand (a placed `hardware.bolt`, say)
  // arrives here with its own internal parts already collapsed into one solid by `toGeom3`,
  // so grouping two composites keeps neither one's sub-structure. That is what this op
  // means, and every saved file that uses it still folds that way. Keeping a group's parts
  // is `group.merge`, just below (TODO/core-076).
  'group.assemble': native('2+', ({ params, inputs }) => {
    const op = 'group.assemble'
    const names = params.names
    if (!Array.isArray(names) || names.length !== inputs.length) {
      throw new Error(
        `${op}: expected one name per operand (${inputs.length}), got ${JSON.stringify(names)}`
      )
    }
    // `add()` below assigns `parts[partName] = object` by plain assignment — a
    // duplicate name would silently overwrite an earlier part instead of erroring,
    // which is the "wrong geometry with no error" failure class `index.js`'s own
    // `normalizeRef` comment already calls out for a different case. Sibling
    // bodies can't collide in practice (`document.js`'s `nextName` counter
    // guarantees "Cube 1"/"Cube 2"), but this op should not *trust* that
    // invariant from outside its own module.
    if (new Set(names).size !== names.length) {
      throw new UserFacingError('registry/operand-names-must-be-unique-got', `${op}: operand names must be unique, got ${JSON.stringify(names)}`)
    }
    // Optional recipe colours (`TODO/io-027`): one entry per operand, `{ color, colorAlpha? }` or
    // `null`. Absent, the op folds as it always did.
    const colors = params.colors
    if (colors !== undefined) {
      if (!Array.isArray(colors) || colors.length !== inputs.length) {
        throw new Error(`${op}: expected one colors entry per operand (${inputs.length}), got ${JSON.stringify(colors)}`)
      }
      colors.forEach((entry, index) => {
        if (entry === null) return
        if (typeof entry !== 'object' || Array.isArray(entry) || entry.color === undefined) {
          throw new Error(`${op}: colors entry ${index + 1} must be null or { color, colorAlpha? }, got ${JSON.stringify(entry)}`)
        }
        assertRecordColor(entry.color, entry.colorAlpha, `${op}: part "${names[index]}"`)
      })
    }
    let group = createGroup()
    inputs.forEach((geometry, index) => {
      const entry = colors?.[index]
      group = entry ? add(group, geometry, names[index], { color: entry.color, colorAlpha: entry.colorAlpha }) : add(group, geometry, names[index])
    })
    return group
  }),

  // Group that keeps its operands' parts (TODO/core-076): every part, hole and clearance lands
  // in one flat group, and each member says how. `members` lines up with `[target, ...operands]`:
  //
  // - **A member with `name`** becomes one part of that name: a plain solid, or a group kept
  //   whole through `toGeom3`, exactly what `group.assemble` does to it. `hidden` may sit beside
  //   it, as in JSCAD's `add(object, name, hidden)`; `prefix` is refused, because `name` is
  //   already the whole name.
  // - **A member without `name`** must be a group, and its parts merge in (`mergeInto`).
  //
  // A new op rather than a `merge: true` flag on `group.assemble`: a build that predates the flag
  // would ignore it and silently collapse the parts, the wrong-geometry-with-no-error failure
  // `index.js` refuses throughout. An unknown op is refused by name. `wholeGroupNative` so the
  // parts arrive intact, and so a `pieces` address is refused rather than ignored.
  //
  // `core/groupMerge.js` is the one writer of these records. Colours and view hides do not live
  // on a `Group` alone, so it bakes the former in here and hands back the latter.
  'group.merge': wholeGroupNative('2+', ({ params, inputs }) => {
    const op = 'group.merge'
    const members = params.members
    if (!Array.isArray(members) || members.length !== inputs.length) {
      throw new Error(`${op}: expected one member per operand (${inputs.length}), got ${JSON.stringify(members)}`)
    }
    let group = createGroup()
    inputs.forEach((/** @type {any} */ input, index) => {
      try {
        group = mergeMember(group, input.value, members[index])
      } catch (error) {
        throw new Error(`${op}: member ${index + 1}: ${error instanceof Error ? error.message : String(error)}`)
      }
    })
    if (group.names.length === 0) {
      throw new Error(`${op}: every part would be hidden, so there is nothing to draw — leave at least one visible`)
    }
    return group
  }),

  // ## Positioning one placed item against another (TODO/core-013)
  //
  // The arithmetic under both of these is `core-001`'s, already ported and covered
  // by `group.spec.js`; these entries are wiring, and deliberately contain no maths
  // of their own. What they add is *reach*: until now `snap`/`align` could only be
  // called as pure functions inside a single recipe's own expansion (which is all
  // `kit.anchor` does), because the fold flattened every operand before any op saw
  // it. They are `rawOperands` entries for that reason — see that flag on
  // `RegistryEntry`, and `index.js`'s `normalizeRef` for the `{ id, pieces }`
  // address a record uses to name one part of another placed item.
  //
  // A survey of 1,617 real `.snap(`/`.align(` calls across 109 of the user's own
  // `.jscad` projects backs the shape of these two entries, and every test case in
  // `registry.spec.js` reproduces a cited call site rather than an invented one;
  // `recipes/__fixtures__/group-snap-align.real-usage.md` is the table.
  //
  // Two things follow V1 exactly and are worth stating, because both look like bugs
  // from the outside:
  //
  //  1. **The named pieces drive the offset; the whole group still moves.** V1's
  //     `Group.prototype.snap(part, ...)` computes from `combine(part)` and then
  //     `map`s the translate over *every* part. A bolt snapped by its head brings
  //     its thread and tap along — that is the entire point of a group.
  //  2. **The result is still a group.** `.snap(...).snap(...)` is the dominant idiom
  //     in the survey, and it only works if the first result's parts are still there
  //     to be named by the second.
  //
  // A bare solid (a placed primitive, not a composite) is not a special case: it has
  // no parts to name, and `calcSnap`/`calcCenterWith` already take `Geom3 | Group`
  // uniformly, so it falls through the same branch minus the group bookkeeping.
  'group.snap': rawNative('2+', ({ params, inputs }) => {
    const op = 'group.snap'
    const [moving, reference] = requireTwoOperands(inputs, op)
    const axes = requireAxes(params.axes, op)
    if (isGroup(moving.value)) {
      return snap(
        moving.value,
        /** @type {string} */ (moving.pieces),
        referenceOf(reference),
        axes,
        params.orientation,
        params.deltaMm
      )
    }
    return transforms.translate(
      calcSnap(moving.value, referenceOf(reference), axes, params.orientation, params.deltaMm),
      moving.value
    )
  }),

  // Same shape as `group.snap`, one argument shorter: V1's `align` has no
  // orientation because it always centres. `deltaMm` may be a scalar or a per-axis
  // vector, exactly as `calcCenterWith` takes it.
  'group.align': rawNative('2+', ({ params, inputs }) => {
    const op = 'group.align'
    const [moving, reference] = requireTwoOperands(inputs, op)
    const axes = requireAxes(params.axes, op)
    if (isGroup(moving.value)) {
      return align(
        moving.value,
        /** @type {string} */ (moving.pieces),
        referenceOf(reference),
        axes,
        params.deltaMm
      )
    }
    return transforms.translate(
      calcCenterWith(moving.value, axes, referenceOf(reference), params.deltaMm),
      moving.value
    )
  }),

  // Rim ops, not edge ops. These round or bevel the whole rim of one axis-aligned
  // face — exactly what V1's `.fillet()`/`.chamfer()` did, and the most `@jscad/
  // modeling` can support. See fillet.js and the TODO/core-003 addendum in
  // docs/decisions/geometry-kernel.md. `orientation` is a face name, not an axis
  // vector, so no angle conversion happens here.
  'modify.filletRim': native(1, ({ params, inputs, policy }) =>
    filletRim(
      {
        radius: params.radius,
        orientation: params.orientation ?? 'z+',
        segments:
          requireSegments(params.segments, 'modify.filletRim') ?? rimSlicesFor(Number(params.radius) || 0, policy),
      },
      inputs[0]
    )
  ),

  'modify.chamferRim': native(1, ({ params, inputs }) =>
    chamferRim({ radius: params.radius, orientation: params.orientation ?? 'z+' }, inputs[0])
  ),

  // ## Resizing and cutting one placed item (TODO/core-019)
  //
  // Three more `jscad-utils` ports, all `operandCount: 1` — they edit one existing
  // solid, so the UI's creation-vs-operation rule keeps them out of the Library panel
  // (which reads `primitive.*` alone) and disables them unless exactly one object is
  // selected. Like the rim pair above, the arithmetic lives in `group.js` and is
  // diffed there against measured V1 output; these entries are dispatch only.
  //
  // No `ui` metadata, and no UI task claims them yet — stated rather than left to be
  // discovered, the same way the `kit.*` trio below says so. A future control that
  // exposes `modify.bisect` should append its record with `supersedes: <original id>`:
  // one body goes in and one two-part group comes out, which is the same "same object,
  // new geometry" lineage `transform.*` already established, not the `consumes` shape
  // a boolean uses.

  // `deltaMm` here is a per-axis `[x, y, z]` vector — deliberately *not* the scalar
  // that `group.snap`'s identically-named param takes. Both are millimetres; only the
  // shape differs, and `enlarge` throws by name rather than coercing a scalar.
  'modify.enlarge': native(1, ({ params, inputs }) => enlarge(inputs[0], params.deltaMm)),

  // `distanceMm` is one scalar: every face moves that far along its own normal
  // (TODO/ai-049), so `0.2` is a 0.2 mm gap on every face, where `enlarge` needs
  // `[0.4, 0.4, 0.4]` and is exact only for a box or a cylinder. A vector throws by name.
  'modify.offset': native(1, ({ params, inputs }) => offset(inputs[0], params.distanceMm)),

  // `sizeMm` is an absolute target size, not a delta; a `0` on an axis means "leave
  // this one alone" (V1's own sentinel). See `fit`'s doc comment for the aspect-ratio
  // quirk a zero axis introduces.
  'modify.fit': native(1, ({ params, inputs }) =>
    fit(inputs[0], params.sizeMm, params.keepAspectRatio ?? false)
  ),

  // Returns a two-part `Group` (`negative`, `positive`), not a solid — which is why
  // `KernelGeometry` admits a `Group` at all.
  //
  // `angleDeg`/`rotateAxis`/`rotateOffsetMm` (TODO/core-021) tilt the cut plane away
  // from perpendicular; all three are optional and omitting them is exactly the
  // straight cut, down to the float. Two defaults are worth knowing before writing a
  // record: an omitted `rotateAxis` follows V1's per-cut-axis table (`x→y`, `y→x`,
  // `z→x`), and an omitted `rotateOffsetMm` hinges on the third axis's **centre**, not
  // on zero. See `bisect`'s doc comment for both, and for why a `y` cut names its
  // halves the opposite way round from an `x` or `z` one.
  'modify.bisect': native(1, ({ params, inputs }) =>
    bisect(
      inputs[0],
      params.axis,
      params.offsetMm,
      params.angleDeg,
      params.rotateAxis,
      params.rotateOffsetMm
    )
  ),

  // ## Splitting one body into printable pieces (TODO/io-007)
  //
  // `bisect` plus a joint: pins (or a tongue) unioned onto piece A, sockets (or a groove) cut
  // out of piece B, returned as a two-part group so each piece stays addressable. The cut, the
  // watertightness refusal, the joint search and the multi-split rule all live in `split.js`;
  // this entry is dispatch only, like Bisect's. Same record shape as Bisect: unnamed,
  // `supersedes` the body it cuts.
  //
  // `wholeGroupNative`, unlike Bisect's plain `native`: multi-split cuts only the part the
  // plane crosses and keeps the others, so `build` must see an already-split body's group
  // un-combined. A plain entry would be handed the flattened union and re-cut it as one solid,
  // silently dropping every earlier piece's name (the spec that caught it:
  // `stores/splitSheet.spec.js`, "a second split keeps the crossed part's name").
  'modify.splitWithJoint': wholeGroupNative(1, ({ params, inputs }) => splitWithJoint(soleOperand(inputs).value, params)),

  // TODO/io-009: an imported model. `asset.mesh` validates and decodes the stored triangles
  // into a mesh value — not a solid, never named, never a body — and `import.mesh` takes it
  // as its `target` and builds the solid (`recipes/importMesh.js`). The pair only ever folds
  // inside a mesh part's expansion; at the top level of a document `asset.mesh` is a data
  // record, like a reference photo, and never reaches here (`document.js`). Neither carries
  // `ui`: an import is not a catalogue row — the part it is wrapped in is.
  'asset.mesh': native(0, ({ params }) => /** @type {any} */ (meshValueOf(params))),
  'import.mesh': wholeGroupNative(1, ({ params, inputs }) => importMesh({ params, inputs })),

  // TODO/ui-030: the four entries below are the first composites to carry `ui`
  // metadata, which is the whole of what puts them in the Library panel's new
  // Hardware section — `src/core/library.js` reads the registry, so nothing there
  // or in `LibraryPanel.vue` names a bolt.
  //
  // Each `defaults` picks **one** representative size out of that part's own
  // table, because a row is a starting point a user then edits, not a catalogue
  // browser: `m10 hex`/20 mm is the bolt `hardware.bolt.spec.js` diffs against V1,
  // `m4` the only metric nut in `nut-specs.js`, `m6` a mid metric washer from
  // core-011's ISO-7089 port, and `608` the skate bearing core-023/core-003
  // measured. Every `fit` is `'loose'` — V1's own and only stated default
  // (`Hardware.Bolt`'s `fit = fit || 'loose'`) — rather than three different
  // judgement calls. `hardware.nut` has no default fit of its own (see its module
  // doc) so naming one here is required, not decorative.
  //
  // TODO/core-060: the bolt row became the one fastener row, **Bolt / screw** (the user's
  // label, 2026-10-15): a **Type** picked before the drag, then a **Size** whose options
  // are that Type's own table. Its defaults are still exactly the bolt above (hex, m10,
  // 20 mm, loose), so a default drop means what it always did.
  'hardware.bolt': composite(0, bolt, {
    label: 'Bolt / screw',
    defaults: { type: 'hex', spec: 'm10', length: 20, fit: 'loose' },
    choice: Object.freeze({ param: 'type', label: 'Type', options: FASTENER_TYPE_OPTIONS }),
    extraChoices: Object.freeze([
      Object.freeze({
        param: 'spec',
        label: 'Size',
        options: keyOptions(fastenerSpecs.hex),
        optionsFor: (/** @type {Record<string, any>} */ params) => keyOptions(fastenerRowsOf(params.type, PARAM_TABLES)),
      }),
    ]),
  }),

  // TODO/core-010: single-record expansion — Hardware.Nut returns one bare CSG in
  // V1, not a Group, so there is no second part to snap this one against. See
  // recipes/hardware.nut.js's module doc for the V1→V3 centring difference this
  // makes explicit.
  'hardware.nut': composite(0, nut, { label: 'Nut', defaults: { spec: 'm4', fit: 'loose' } }),

  // TODO/core-011: `Hardware.Washer` returns a two-part Group in V1 — `washer`
  // always, `clearance` only `if (fit)`. See recipes/hardware.washer.js's module doc
  // for the V1→V3 hidden-clearance divergence this makes explicit.
  'hardware.washer': composite(0, washer, {
    label: 'Washer',
    defaults: { spec: 'm6', fit: 'loose' },
  }),

  // TODO/core-023: no V1 source exists at all — `jscad-hardware` has no `Bearing`
  // factory (`docs/decisions/geometry-kernel.md`, Finding 2). One-record expansion,
  // simpler than washer: no `fit`/conditional second part. See
  // recipes/hardware.bearing.js's module doc.
  'hardware.bearing': composite(0, bearing, { label: 'Bearing', defaults: { spec: '608' } }),

  // TODO/core-027: `Hardware.Screw.PanHead`/`.FlatHead` — a Group of head + thread
  // (+ a hidden headClearSpace when `clearLength` is given). Not a bolt variant: no
  // fit/tap solids, and FlatHead's head is a cone, not a countersink cut. See
  // recipes/hardware.screw.js's module doc.
  //
  // Deliberately **no `ui` block**, and now for good (TODO/core-060): screws are reached
  // through the **Bolt / screw** row's Type — `hardware.bolt`'s `pan`, `flat`, `woodPan`
  // and `woodFlat` share this recipe's head-and-thread builder
  // (`recipes/fastener-geometry.js`). This op is replay-only, like the six screen ops in
  // core-058: a saved screw keeps building and keeps its own Inspector dropdowns
  // (PARAM_SCHEMAS below), which don't depend on `ui`.
  'hardware.screw': composite(0, screw),

  // TODO/core-012: §6's three Kit-part rows. All three expand through the
  // `profile.*` pair above rather than building geometry themselves; `kit.anchor` is
  // the one recipe in the project that touches `@jscad/modeling` at all, and only to
  // measure throwaway probe geometry for a snap it then bakes in as a number (see
  // recipes/kit.anchor.js). TODO/ui-031 gave all three `ui` metadata, which was
  // indeed the only thing standing between them and the panel — no recipe, fold or
  // component change was needed, exactly as the note here predicted.
  //
  // `kit.board` and `kit.boardFrame` are the two entries in the whole catalogue
  // whose recipes have **required** params with no default of their own
  // (`cornerRadius`; the frame's four sizes), so `defaults` here is load-bearing
  // rather than a convenience: without it the row would throw the instant it was
  // picked up. The numbers are core-012's own spec fixtures — a representative
  // starting board a user then edits, the same way `hardware.bolt` names one spec
  // out of a table rather than offering the table.
  'kit.board': composite(0, board, {
    label: 'Board',
    defaults: { width: 40, height: 30, cornerRadius: 3 },
  }),
  'kit.boardFrame': composite(0, boardFrame, {
    label: 'Board Frame',
    defaults: { outerWidth: 40, outerHeight: 30, innerWidth: 30, innerHeight: 20, cornerRadius: 3 },
  }),
  // V1's own `Anchor(width = 10, height = 10)` defaults, named here rather than
  // left implicit, so the Inspector shows what the row actually placed.
  'kit.anchor': composite(0, anchor, { label: 'Anchor', defaults: { width: 10, height: 10 } }),
  // A phone-in-a-case stand-in to subtract from a plate (recipes/kit.phone.js). Every
  // default is the recipe's own, repeated so the Inspector shows what was placed.
  //
  // TODO/core-057: one row, a Model dropdown (the `choice`) and a Case dropdown
  // (`extraChoices`), the same shape as the Raspberry Pi's. A new placement writes `model`,
  // `case` and the enlarge fields; the eight numerics are left off so they follow the table
  // until the user edits one. A record with none of them is a pre-core-057 document and
  // replays as the old fused `phone` body (recipes/kit.phone.js).
  'kit.phone': composite(0, phone, {
    label: 'Phone',
    defaults: {
      model: DEFAULT_PHONE_MODEL,
      case: DEFAULT_PHONE_CASE,
      caseEnlarge: 0,
      caseEnlargeX: 0,
      caseEnlargeY: 0,
      caseEnlargeZ: 0,
      plateauClearance: 0,
    },
    choice: Object.freeze({
      param: 'model',
      label: 'Model',
      options: Object.freeze(
        PHONE_MODELS.map((row) => Object.freeze({ value: row.id, label: row.label }))
      ),
    }),
    extraChoices: Object.freeze([
      Object.freeze({
        param: 'case',
        label: 'Case',
        options: Object.freeze(
          Object.entries(PHONE_CASES).map(([id, preset]) => Object.freeze({ value: id, label: preset.label }))
        ),
      }),
    ]),
    nameFor: phoneDisplayName,
    absent: Object.freeze({ model: DEFAULT_PHONE_MODEL, case: LEGACY_PHONE_CASE }),
  }),

  // TODO/core-014: the catalogue's largest recipe — a whole Raspberry Pi board, every
  // connector, with one `model` param picking the revision (2/3/4/5) the way
  // `hardware.bolt`'s `spec` picks a size. Like `kit.anchor` it measures throwaway
  // probe geometry to resolve V1's ~120 chained snap/align/midlineTo calls, and bakes
  // each result in as a plain translate; see recipes/raspberrypi.bplus.js's module
  // doc for the two deliberate narrowings from V1 (no `dimCheck` rulers, and mounting
  // holes as hidden parts rather than subtracted `group.holes`).
  //
  // TODO/ui-031: **one row with a `model` choice on it**, not four rows. That is
  // `core-014a`'s own "one factory, not one draggable per revision" decision carried
  // into the UI, and the alternative was weighed rather than assumed — four Pi rows
  // plus five camera rows would turn a 26-row panel into a 33-row one in which nine
  // of the rows are the same two parts, and would bake a revision list into the
  // panel that the recipe is supposed to own.
  //
  // The default is **4**, not the recipe's own `DEFAULT_MODEL` of 2. Those are
  // answering different questions: the recipe's default is V1's (`BPlus(model = 2)`,
  // a 2014 board) and has to stay put or every existing document line changes
  // meaning, while a Library row is a starting point for new work, where the
  // current-generation board is the honest guess. Same reason `hardware.nut`'s row
  // names a `fit` the recipe itself has no default for.
  'raspberrypi.bplus': composite(0, bplus, {
    label: 'Raspberry Pi',
    defaults: { model: 4 },
    choice: modelChoice(BPLUS_MODELS, {
      2: 'Pi 2 / B+',
      3: 'Pi 3',
      4: 'Pi 4',
      5: 'Pi 5',
    }),
  }),

  // TODO/core-015: the five Raspberry Pi camera boards — v1, v2, v3, the official HQ
  // and Arducam's HQ clone — behind one `model` param, the same shape as `bplus` above
  // and for the same reason. Same probe-and-bake mechanism too; what is new is that
  // some parts are derived from *another part's record* rather than from a primitive
  // (`modify.enlarge` for the `-nogo` keep-outs, `transform.rotate` for the HQ
  // variants' three copied corner holes), which the fold already supports and no new
  // op was needed for.
  //
  // TODO/ui-031: the second and last row with a choice, same shape as `bplus` above.
  // Its default *is* the recipe's own `v3` here, because that default was already a
  // port decision rather than a carried-over V1 constant (V1 ships five separate
  // factories with no shared entry point) and was already chosen as "the
  // current-generation standard camera" — the same question a Library row asks.
  'raspberrypi.cameraModule': composite(0, cameraModule, {
    label: 'Camera Module',
    defaults: { model: 'v3' },
    choice: modelChoice(CAMERA_MODULE_MODELS, {
      v1: 'Camera v1',
      v2: 'Camera v2',
      v3: 'Camera v3',
      hq: 'HQ Camera',
      'arducam-hq': 'Arducam HQ',
    }),
  }),

  // TODO/core-016: the two Raspberry Pi touch displays. These are the first recipes to
  // hit `docs/decisions/composite-recipe-geometry.md`'s Family B requirement — V1's
  // factories take the *board* as a required argument — and the decision it records is
  // to drop it. Both expand standalone in their own lens-corner frame; V1's closing
  // `align('piMountingPad1'/'piMountingPost1', rpi.parts.hole1, 'xy')` +
  // `snap(..., rpi.parts.mb, 'z', 'outside+')` is not geometry but an assembly step,
  // and it is already shipped as ui-026's Snap/Align control, sub-part addressed as
  // `{ id, pieces: 'piMountingPad1' }`. Each pad and post is therefore its own named
  // part rather than one merged solid, so ui-016's pick-depth can reach it.
  //
  // See raspberrypi.touchScreen2.js's NO_GO_POWER_MM for the one call that genuinely
  // mixed frames, and what dropping the board narrows about it.
  //
  // TODO/ui-031 gave both `ui` metadata; TODO/core-058 took it back off all six screens,
  // which are now offered through `raspberrypi.screen` below. These entries stay so a
  // project saved before that still replays — they are simply no longer Library rows.
  'raspberrypi.touchDisplay7inch': composite(0, touchDisplay7inch),
  'raspberrypi.touchScreen2': composite(0, touchScreen2),

  // TODO/core-017: the four small displays. Family B again — every one of these takes
  // an external board in V1 and every one of them drops it here — but with a wrinkle
  // the touch pair did not have: `PiTFT22`/`PiTFT24` never *use* the board, they
  // forward it into `Hat(piMotherBoard, options)`, so dropping it means calling a
  // standalone Hat. That expansion lives in recipes/raspberrypi.hat.js and is shared
  // by both; TODO/core-018 should register it as `raspberrypi.hat` rather than
  // re-porting `hat.js` (see that module's header).
  //
  // These are also the first recipes to use `boolean.*` and `modify.*` ops *inside*
  // an expansion rather than as document-level operators. Two things came out of
  // that, both written up in recipes/raspberrypi.miniPiTFT.js's module doc: a
  // composite cannot address a sibling record's sub-part except through
  // `group.snap`/`group.align` (an op-level rule, not a nesting one), so V1's chained
  // `.bisect().parts.negative` ports as the same half-space subtraction `bisect`
  // itself performs; and `modify.chamferRim` had to learn V1's negative-radius
  // semantics, because `miniPiTFT`'s display clearance is an outward flare rather
  // than a bevel. All four gained `ui` metadata in TODO/ui-031 and lost it again in
  // TODO/core-058, like the touch pair above.
  'raspberrypi.miniPiTFT': composite(0, miniPiTFT),
  'raspberrypi.piTFT22': composite(0, piTFT22),
  'raspberrypi.piTFT24': composite(0, piTFT24),
  'raspberrypi.hyperPixel4Rectangular': composite(0, hyperPixel4Rectangular),

  // TODO/core-058: **one row for the six screens**, with a Screen model choice — the
  // `bplus`/`cameraModule` shape one level up. Unlike those two it merges no geometry:
  // recipes/raspberrypi.screen.js dispatches to the screen's own recipe unchanged.
  //
  // The labels are the six old rows' own. `touchScreen2`'s is V1's factory name. Its
  // dimensions are those of Raspberry Pi's 5-inch Touch Display 2
  // (https://pip-assets.raspberrypi.com/categories/1083-raspberry-pi-touch-display-2/documents/RP-010430-MM-3-touch-display-2-5-inch-product-brief.pdf),
  // not of a HyperPixel 4, which is what V1's doc comment called it and what
  // `hyperPixel4Rectangular` actually is.
  //
  // A drop is named after the screen chosen ("Touchscreen 2 1"), not after the row, so
  // the Inspector and every saved operand label read exactly as they did when each
  // screen was its own row.
  'raspberrypi.screen': composite(0, screen, {
    label: 'Raspberry Pi Screen',
    defaults: { model: 'touchDisplay7inch' },
    choice: modelChoice(SCREEN_MODELS, SCREEN_LABELS, 'Screen model'),
    nameFor: (params) => SCREEN_LABELS[String(params.model ?? 'touchDisplay7inch')] ?? 'Raspberry Pi Screen',
  }),

  // TODO/core-018: the four accessories. `raspberrypi.hat` is the standalone Hat
  // expansion core-017 already shipped as a module because PiTFT22/PiTFT24 needed it
  // first — registered here rather than re-ported, so all three ops are the same
  // geometry from the same call. The other three are new, and each contributes
  // something the catalogue did not have:
  //
  // - `activeCoolingFan` is the only recipe with nothing to measure. Every offset is
  //   a literal constant, so it expands to a plain boolean chain with no probe.
  // - `hatStandoff` takes its two *diameters* from core-014's tables/rpi-parts.js and
  //   neither of its heights, which V1 passes explicitly (10 and 13, not the table's
  //   1.5 and 4). That split is asserted in its spec because taking the table
  //   wholesale builds a plausible-looking standoff that is 8.5mm too short.
  // - `spacer` is the Family B recipe whose board parameter V1 *itself* probes away
  //   (`spacer.js:52`), the first to reuse a sibling composite (`kit.boardFrame`) as
  //   a record rather than re-port it, and the only one with real trigonometry. It
  //   also found the catalogue's sharpest V1 quirk: `CAG.roundedRectangle` silently
  //   clamps a too-large corner radius rather than rejecting it, so the brace V1
  //   asks to round at 3.1 is really rounded at 3.0. See rpi-recipe-kit.js's
  //   `clampCornerRadius`, and that recipe's module doc for the rest.
  //
  // All four gained `ui` metadata in TODO/ui-031.
  'raspberrypi.activeCoolingFan': composite(0, activeCoolingFan, {
    label: 'Active Cooling Fan',
    defaults: {},
  }),
  'raspberrypi.hat': composite(0, hat, { label: 'HAT', defaults: {} }),
  'raspberrypi.hatStandoff': composite(0, hatStandoff, { label: 'HAT Standoff', defaults: {} }),
  'raspberrypi.spacer': composite(0, spacer, { label: 'Spacer', defaults: {} }),

  // ## Gears (M11, TODO/core-041)
  //
  // `gear.spur` expands to `profile.gear` → (a 2D bore subtract) → `profile.extrudeLinear`
  // → a centring translate; see `recipes/gear.spur.js`. Every gear's `ui` (its Library row,
  // and so the AI create tool's entry) and Inspector fields are `src/core/gear/catalogue.js`'s
  // (TODO/ui-057).
  'gear.spur': composite(0, spur, GEAR_UI['gear.spur']),
  // TODO/core-043: the ring (`profile.gear` kind `internal` → extrude → centre, plus hidden
  // `bore` and `pitch`) and the rack (kind `rack` → extrude → centre, plus a hidden `pitch`
  // box whose +Y face is the pitch line).
  'gear.ring': composite(0, ring, GEAR_UI['gear.ring']),
  'gear.rack': composite(0, rack, GEAR_UI['gear.rack']),
  // TODO/core-044: two gear.spur records meshed by `src/core/gear/mesh.js` — the pinion turned
  // to the mesh phase and moved one centre distance along +X, parts `drive` and `pinion`.
  // TODO/FIND-core-088: this and the three assemblies below are `separateParts` — their parts are
  // meshed clear of each other (`mesh.js`), so an export writes one shell per part, not a union.
  'gear.pair': composite(0, pair, GEAR_UI['gear.pair'], ASSEMBLY),
  // TODO/core-045: a straight bevel gear — `profile.gear` kind `bevel` (the large-end section)
  // → `profile.extrudeToApex`, apex at the origin, plus hidden `bore`, `pitchCone` and `apex`
  // (and, TODO/core-048 and core-087, the shaft features' parts). `core-046` places a pair.
  'gear.bevel': composite(0, bevel, GEAR_UI['gear.bevel']),
  // TODO/core-046: two gear.bevel records meshed by `src/core/gear/mesh.js` — apexes on the
  // origin, the pinion turned to the mesh phase and stood up Σ about +Y; parts `drive` and
  // `pinion`.
  'gear.bevelPair': composite(0, bevelPair, GEAR_UI['gear.bevelPair'], ASSEMBLY),
  // TODO/core-047: the worm (`profile.gear` kind `worm` → `profile.extrudeLinear` with
  // `leadMm` → centre, plus hidden `bore` and `pitch`), its non-throated wheel (a helical
  // `gear.spur` at the worm's lead angle — gear.spur's records), and the pair placed by
  // `src/core/gear/mesh.js`'s crossed-axis rules, parts `wheel` and `worm`.
  'gear.worm': composite(0, worm, GEAR_UI['gear.worm']),
  'gear.wormWheel': composite(0, wormWheel, GEAR_UI['gear.wormWheel']),
  'gear.wormPair': composite(0, wormPair, GEAR_UI['gear.wormPair'], ASSEMBLY),
  // TODO/core-049: a sun, N planets, a ring of S + 2P teeth and an optional carrier plate with
  // pins, counts and phases from `src/core/gear/planetary.js` (equal spacing, the nearest valid
  // set in the error); parts `sun`, `planet-1…N`, `ring`, `carrier`, `pins`.
  'gear.planetary': composite(0, planetary, GEAR_UI['gear.planetary'], ASSEMBLY),

  // TODO/core-074: true helical threads. `profile.thread` builds one (`./thread.js`: the
  // transverse section twisted once per lead, the chamfer clamped into the slices, a nut's
  // collar as a fixed outer loop — one extrudeFromSlices, no boolean, checked closed); the three
  // composites resolve a size and emit one record each — parts `rod`, `hole` (a cutter, and a
  // drill part: see DRILL_PARTS) and `nut`. TODO/ui-080 adds `thread.pair` (a rod and its
  // cutter side by side) and the Library rows, from `../thread/catalogue.js`.
  'profile.thread': native(0, ({ params, policy }) => buildThread(params, policy)),
  'thread.rod': composite(0, rod, THREAD_UI['thread.rod']),
  'thread.hole': composite(0, threadHole, THREAD_UI['thread.hole']),
  'thread.nut': composite(0, threadNut, THREAD_UI['thread.nut']),
  'thread.pair': composite(0, threadPair, THREAD_UI['thread.pair'], ASSEMBLY),

  // TODO/core-095: hinges. One record resolves every number (`../hinge/dimensions.js`), so the
  // two halves, the keep-outs, the bore and the hardware cannot drift apart. Parts `leafA`/`leafB`
  // or `clevis`/`tang`, the hidden drill parts `keepOutA`, `keepOutB` and `boltBore` (see
  // DRILL_PARTS), and a bolted hinge's `bolt`, `nut`, `springWasher` and `washer`. TODO/ui-165
  // adds the Library rows (`HINGE_UI`, each with a Pin choice) and the Inspector's fields.
  // `separateParts`: the halves never touch, so an export writes each as its own shell.
  'hinge.butt': composite(0, hingeButt, HINGE_UI['hinge.butt'], ASSEMBLY),
  'hinge.clevis': composite(0, hingeClevis, HINGE_UI['hinge.clevis'], ASSEMBLY),

  // Deliberately absent, and not an oversight — TODO/core-003 spiked this:
  //
  // - `modify.fillet`/`modify.chamfer` on a *selected edge*. Not viable on this
  //   kernel: V3 has no fillet op, cannot erode a solid (`expand` throws on a
  //   negative delta), and leaves boolean results as polygon soup with no shared-edge
  //   topology to name an edge with. Registering the rim ops above under the bare
  //   names `fillet`/`chamfer` would misrepresent what they do to the UI's tool
  //   enablement, which is why they carry `Rim` in their names.
  //
  // `hardware.bearing` was in this same "spiked, not yet registered" state as of
  // core-003 — see `docs/decisions/geometry-kernel.md` Finding 2 — but TODO/core-023
  // supplied the missing spec table and it is now registered above, alongside
  // `hardware.bolt`/`nut`/`washer`.
})

// ## Runtime entries: user parts (TODO/core-037)
//
// Everything above is fixed at build time and frozen. A **user part** is not: it is a
// plain-JSON definition (`src/core/userPart.js`) that arrives with a project file or from
// the user's local library, and is registered here as a `composite` entry under the
// `user.` namespace so the fold, `getEntry` and `src/core/library.js` treat it exactly as
// they treat `hardware.bolt` — one mechanism, no per-part code anywhere.
//
// It lives in a side table rather than in `registry` itself, for two reasons: `registry`
// is frozen and a lot of code (and every fold cache) relies on its identity, and a
// runtime entry must only ever be reachable through the **real** catalogue — a test's
// fake registry, or an older build's, never sees one (`lookupEntry`). Only `user.*` keys
// are accepted, so a definition can never shadow a built-in op.
//
// `userPart.js` is the only writer; it rebuilds the whole table whenever a layer changes.

/** The namespace every runtime entry lives under. */
export const RUNTIME_OP_PREFIX = 'user.'

/** @type {Map<string, RegistryEntry>} */
let runtimeEntries = new Map()

/**
 * Replace every runtime entry at once.
 *
 * @param {ReadonlyMap<string, RegistryEntry>} entries Keyed by op; every key must start
 *   with {@link RUNTIME_OP_PREFIX}.
 * @returns {void}
 * @throws {Error} For a key outside the namespace — a programming error, so loud.
 */
export function setRuntimeEntries(entries) {
  for (const op of entries.keys()) {
    if (!op.startsWith(RUNTIME_OP_PREFIX) || op.length === RUNTIME_OP_PREFIX.length) {
      throw new Error(`runtime registry: "${op}" is outside the ${RUNTIME_OP_PREFIX}* namespace`)
    }
  }
  runtimeEntries = new Map(entries)
}

/**
 * Look an op up without throwing: the catalogue's own entry, else — for the real
 * catalogue only — a runtime `user.*` entry.
 *
 * An **own** property check, so a record naming `constructor` or `__proto__` finds
 * nothing rather than something off `Object.prototype`.
 *
 * @param {string} op
 * @param {Readonly<Record<string, RegistryEntry>>} [ops] See {@link getEntry}.
 * @returns {RegistryEntry | undefined}
 */
export function lookupEntry(op, ops = registry) {
  if (typeof op !== 'string') return undefined
  if (Object.hasOwn(ops, op)) return ops[op]
  if (ops === registry && op.startsWith(RUNTIME_OP_PREFIX)) return runtimeEntries.get(op)
  return undefined
}

/**
 * Look up an op, failing by name rather than returning `undefined` — a mistyped or
 * malicious `op` in an NDJSON document must be a loud error, never a silent skip.
 *
 * @param {string} op
 * @param {Readonly<Record<string, RegistryEntry>>} [ops] Catalogue to look up
 *   against; defaults to the real one. A caller evaluating against a different
 *   registry (`evaluate`'s `options.registry` — a test's fake registry, or a
 *   future document-scoped registry) must pass that same registry here, or this
 *   would report one of its ops as unknown regardless of what `ops` it was found
 *   in a moment earlier.
 * @returns {RegistryEntry}
 */
export function getEntry(op, ops = registry) {
  const entry = lookupEntry(op, ops)
  if (!entry) {
    throw new Error(`unknown op "${op}" — not in the kernel registry`)
  }
  return entry
}

/**
 * Whether an op can run against a selection of exactly `count` objects.
 *
 * This is the predicate the UI's tool-enablement logic calls: a creation tool is
 * offered when nothing is selected, a single-object tool only at exactly one, a
 * boolean only at two or more. Answering from the registry is what stops the
 * creation-vs-operation rule from being re-implemented (and drifting) in the UI.
 *
 * @param {string} op
 * @param {number} count Number of currently selected operands.
 * @param {Readonly<Record<string, RegistryEntry>>} [ops] See {@link getEntry}.
 * @returns {boolean}
 */
export function acceptsOperandCount(op, count, ops = registry) {
  const { operandCount } = getEntry(op, ops)
  return operandCount === '2+' ? count >= 2 : count === operandCount
}

/**
 * Throw unless `count` operands satisfy the op's `operandCount`.
 *
 * @param {string} op
 * @param {number} count
 * @param {Readonly<Record<string, RegistryEntry>>} [ops] See {@link getEntry}.
 * @returns {void}
 */
export function assertOperandCount(op, count, ops = registry) {
  if (!acceptsOperandCount(op, count, ops)) {
    const { operandCount } = getEntry(op, ops)
    throw new Error(
      `${op}: expected ${operandCount === '2+' ? '2 or more' : operandCount} operand(s), got ${count}`
    )
  }
}

// ## Editable composite params (TODO/ui-052)
//
// `OpUiChoice` above answers "which variant do you want **before** dragging?" for two
// recipes. This answers the same question **after** placement, for every param of every
// composite that has a real catalogue behind it — a Pi's `model`, a bolt's `spec`/`fit`/
// `length` — so the Inspector can render a dropdown instead of a read-only text field.
//
// The same "derived, not hand-copied" rule `modelChoice` follows: every option list is
// read off the recipe's own exported list or the size table the recipe itself looks the
// value up in, so a new bolt spec appears in the dropdown the moment it is in the table,
// and a dropdown can never offer a value the recipe then throws on.
//
// **A composite with no entry here stays read-only** — the fail-safe default. A recipe
// whose params nobody has described is not guessed at: `kit.*` (plain sizes) and the
// fixed-shape `raspberrypi.*` accessories are absent on purpose until someone asks.

/**
 * @typedef {object} EnumParamSchema
 * @property {'enum'} kind
 * @property {string} label What the Inspector calls the field, e.g. `"Model"`.
 * @property {readonly OpUiOption[]} options Every value the recipe accepts **given the
 *   other params** — a bolt's `fit` list is read from the chosen `spec`'s own table row.
 * @property {string | number | boolean} [default] What the op builds with when the record carries no
 *   value — a Cube placed before `TODO/core-080` rounds about `'z'`.
 * @property {string} [group] `'shaft'`: listed under the collapsed **Shaft & hub** group (`TODO/ui-057`).
 * @property {string} [testId] The field's `data-testid`, where it is not `inspector-param-<key>`.
 */

/**
 * @typedef {object} NumberParamSchema
 * @property {'number'} kind
 * @property {string} label
 * @property {'mm' | 'deg' | ''} unit
 * @property {number} [exclusiveMin] Values must be strictly greater than this — every
 *   composite length here is a positive size.
 * @property {number} [min] Values must be at least this (`TODO/ui-055`: a user part's
 *   exposed range, inclusive at both ends).
 * @property {number} [max] Values must be at most this.
 * @property {number} [default] The recipe's own default, for a param the record does not
 *   carry — a Pi placed from the Library has no `clearance` field, yet the recipe used 5.
 * @property {boolean} [integer] A whole number only.
 * @property {boolean} [stepper] Offer − and + buttons: a tooth count (`TODO/ui-057`).
 * @property {number} [step] How far a stepper button moves, 1 when absent (`TODO/core-049`).
 * @property {readonly number[]} [quickPicks] Usual values, each one tap.
 * @property {string} [note] A derived value printed beside the field (a module's circular pitch).
 * @property {string} [group] As {@link EnumParamSchema}`.group`.
 * @property {string} [testId] As {@link EnumParamSchema}`.testId`.
 */

/** @typedef {EnumParamSchema | NumberParamSchema} ParamSchema */

/**
 * The size tables a schema reads its option lists from — the same objects
 * `index.js`'s `DEFAULT_TABLES` hands a recipe, so a dropdown and the recipe that will
 * receive its value always agree. A test passes a fake (CLAUDE.md: mock at the boundary).
 *
 * @typedef {object} ParamTables
 * @property {Readonly<Record<string, { fitDiameterMm: Readonly<Record<string, number>> }>>} boltSpecs
 * @property {Readonly<Record<string, unknown>>} nutSpecs
 * @property {Readonly<Record<string, unknown>>} washerSpecs
 * @property {Readonly<Record<string, unknown>>} bearingSpecs
 * @property {Readonly<Record<string, unknown>>} screwSpecs
 * @property {Readonly<Record<string, number>>} FIT_CLEARANCE_MM
 * @property {Readonly<Record<string, Readonly<Record<string, { fitDiameterMm?: Readonly<Record<string, number>> }>>>>} [fastenerSpecs]
 *   `hardware.bolt`'s sizes per Type (`TODO/core-060`). Optional so a fake for another op
 *   need not build one; `socket`/`hex` then fall back to `boltSpecs`.
 */

/** @type {ParamTables} */
const PARAM_TABLES = Object.freeze({
  boltSpecs,
  nutSpecs,
  washerSpecs,
  bearingSpecs,
  screwSpecs,
  FIT_CLEARANCE_MM,
  fastenerSpecs,
})

/**
 * One option per key of a table, labelled by the key itself — a spec name like
 * `m10 hex` is already what a user reads on the part.
 *
 * @param {Readonly<Record<string, unknown>> | undefined} table
 * @returns {readonly OpUiOption[]}
 */
function keyOptions(table) {
  return Object.freeze(Object.keys(table ?? {}).map((key) => Object.freeze({ value: key, label: key })))
}

/**
 * The size rows for a fastener Type. A fake `tables` without `fastenerSpecs` still answers
 * for `socket`/`hex`, from `boltSpecs` keys split on their suffix — the same split the real
 * table is built by.
 *
 * @param {unknown} type
 * @param {ParamTables} tables
 * @returns {Readonly<Record<string, { fitDiameterMm?: Readonly<Record<string, number>> }>> | undefined}
 */
function fastenerRowsOf(type, tables) {
  if (typeof type !== 'string' || !FASTENER_TYPES.includes(/** @type {any} */ (type))) return undefined
  const real = tables.fastenerSpecs?.[type]
  if (real !== undefined) return real
  if (type !== 'socket' && type !== 'hex') return undefined
  const tail = ` ${type}`
  return Object.fromEntries(
    Object.entries(tables.boltSpecs)
      .filter(([key]) => key.endsWith(tail))
      .map(([key, row]) => [key.slice(0, -tail.length), row])
  )
}

/**
 * The row for a fastener's size, or `undefined` when the Type or size is not one there is.
 *
 * @param {Record<string, any>} params
 * @param {ParamTables} tables
 * @returns {{ fitDiameterMm?: Readonly<Record<string, number>> } | undefined}
 */
function fastenerRowOf(params, tables) {
  const rows = fastenerRowsOf(params.type, tables)
  return rows !== undefined && typeof params.spec === 'string' && Object.hasOwn(rows, params.spec) ? rows[params.spec] : undefined
}

/**
 * After an edit to a new-shape `hardware.bolt`, bring the values the edit did **not** name
 * back in line with the ones it did (`TODO/core-060`): a Type change that strands the
 * Size falls back to that Type's default size; a Fit the new Type/Size lacks falls back to
 * the Type's default fit, or is dropped where the size has no fit data at all.
 *
 * A value the edit names itself is never coerced — `paramEdit.js`'s validation reports it
 * by name. A bound (`{ $var }`) value is never coerced either: it is resolved and checked
 * in the fold, and reported there.
 *
 * @param {Record<string, any>} params The complete params after the change.
 * @param {readonly string[]} changedKeys
 * @param {ParamTables} tables
 * @returns {Record<string, any>}
 */
function reconcileBoltEdit(params, changedKeys, tables) {
  const rows = params.type === undefined ? undefined : fastenerRowsOf(params.type, tables)
  if (rows === undefined) return params
  let next = params
  if (!changedKeys.includes('spec') && typeof next.spec === 'string' && !Object.hasOwn(rows, next.spec)) {
    next = { ...next, spec: DEFAULT_SIZE_BY_TYPE[/** @type {keyof typeof DEFAULT_SIZE_BY_TYPE} */ (next.type)] }
  }
  const row = fastenerRowOf(next, tables)
  if (row === undefined || changedKeys.includes('fit') || (next.fit !== undefined && typeof next.fit !== 'string')) return next
  const fits = row.fitDiameterMm
  if (fits === undefined) {
    if (!('fit' in next)) return next
    const { fit: _stale, ...rest } = next
    return rest
  }
  if (next.fit !== undefined && !Object.hasOwn(fits, next.fit)) return { ...next, fit: defaultFitFor(next.type) }
  return next
}

/**
 * @param {string} label
 * @param {readonly OpUiOption[]} options
 * @param {string | number} [fallback] The op's own value for a record that carries none.
 * @returns {EnumParamSchema}
 */
function enumParam(label, options, fallback) {
  return Object.freeze({ kind: 'enum', label, options, ...(fallback === undefined ? {} : { default: fallback }) })
}

/**
 * A non-negative millimetre field that defaults to zero (an enlarge, a clearance).
 *
 * @param {string} label
 * @returns {NumberParamSchema}
 */
function mmNonNegativeParam(label) {
  return Object.freeze({ kind: 'number', label, unit: 'mm', min: 0, default: 0 })
}

/**
 * @param {string} label
 * @param {number} [fallback] The recipe's own default, when it has one.
 * @returns {NumberParamSchema}
 */
function mmParam(label, fallback) {
  return Object.freeze({
    kind: 'number',
    label,
    unit: 'mm',
    exclusiveMin: 0,
    ...(fallback === undefined ? {} : { default: fallback }),
  })
}

/**
 * The Library's own labelled choice for `op` — reused rather than re-labelled, so the
 * pre-drag picker and the Inspector's dropdown can never name one model two ways.
 *
 * @param {string} op
 * @returns {readonly OpUiOption[]}
 */
function choiceOptionsOf(op) {
  const options = registry[op]?.ui?.choice?.options
  if (!options) throw new Error(`paramOptions: ${op} has no Library choice to read its options from`)
  return options
}

/**
 * @typedef {object} ParamSchemaEntry
 * @property {(params: Record<string, any>, tables: ParamTables) => Record<string, ParamSchema>} params
 * @property {Readonly<Record<string, string>>} [partAliases] Real part renames between
 *   variants — see `BPLUS_PART_ALIASES` for what qualifies.
 * @property {(params: Record<string, any>) => Record<string, any>} [normalize] Read a
 *   record's params in the op's current shape, when older records may hold an earlier one
 *   (`TODO/core-060`: a `{ spec: 'm10 hex' }` bolt). Pure; the record itself is never
 *   rewritten by reading it — see {@link normalizedParams}.
 * @property {(params: Record<string, any>, changedKeys: readonly string[], tables: ParamTables) => Record<string, any>} [reconcile]
 *   After an edit, bring the params the edit did not name back in line with the ones it
 *   did — see {@link reconcileParamEdit}.
 * @property {(param: string) => readonly string[]} [dependsOn] The other params a choice
 *   field follows — see {@link choiceDependencies}.
 */

/** A Cube's `roundAxis` choices (`TODO/core-080`), labelled as the axis it names. */
const ROUND_AXIS_OPTIONS = Object.freeze(ROUND_AXES.map((axis) => Object.freeze({ value: axis, label: axis.toUpperCase() })))

/** @type {Readonly<Record<string, ParamSchemaEntry>>} */
const PARAM_SCHEMAS = Object.freeze({
  // TODO/core-080: a **native** op's entry *extends* its generic fields rather than replacing
  // them — Size stays the plain X/Y/Z vector the Inspector, the resize handles and variable
  // binding already read off the record. Only the two optional params are described here.
  'primitive.cuboid': {
    params: () => ({
      roundRadius: mmNonNegativeParam('Corner radius'),
      roundAxis: enumParam('Rounded axis', ROUND_AXIS_OPTIONS, 'z'),
    }),
  },
  // TODO/core-057: the model and the case are choices; the eight sizes are shown at what the
  // table (plus the case) resolves to, so an untouched field reads as the real number.
  'kit.phone': {
    params: (params) => {
      /** @type {ReturnType<typeof resolvePhone> | undefined} */
      let sized
      try {
        sized = resolvePhone(params)
      } catch {
        // A half-typed model: the enums still list their options, the numbers have no default.
        sized = undefined
      }
      const principal = sized?.plateaus[0]
      return {
        model: enumParam('Model', choiceOptionsOf('kit.phone')),
        case: enumParam('Case', registry['kit.phone'].ui?.extraChoices?.[0]?.options ?? []),
        caseEnlarge: mmNonNegativeParam('Case enlarge'),
        caseEnlargeX: mmNonNegativeParam('Case enlarge X'),
        caseEnlargeY: mmNonNegativeParam('Case enlarge Y'),
        caseEnlargeZ: mmNonNegativeParam('Case enlarge Z'),
        plateauClearance: mmNonNegativeParam('Plateau clearance'),
        width: mmParam('Width', sized?.width),
        length: mmParam('Length', sized?.length),
        thickness: mmParam('Thickness', sized?.thickness),
        cornerRadius: Object.freeze({ kind: 'number', label: 'Corner radius', unit: 'mm', min: 0, ...(sized ? { default: sized.cornerRadius } : {}) }),
        plateauWidth: mmParam('Plateau width', principal?.widthMm),
        plateauLength: mmParam('Plateau length', principal?.lengthMm),
        plateauHeight: mmParam('Plateau height', principal?.heightMm),
        plateauCornerRadius: Object.freeze({ kind: 'number', label: 'Plateau corner radius', unit: 'mm', min: 0, ...(principal ? { default: principal.cornerRadiusMm } : {}) }),
      }
    },
  },
  'raspberrypi.bplus': {
    params: () => ({
      model: enumParam('Model', choiceOptionsOf('raspberrypi.bplus')),
      clearance: mmParam('Clearance', DEFAULT_CLEARANCE_MM),
    }),
    partAliases: BPLUS_PART_ALIASES,
  },
  'raspberrypi.cameraModule': {
    params: () => ({ model: enumParam('Model', choiceOptionsOf('raspberrypi.cameraModule')) }),
  },
  // TODO/core-058: no `partAliases` — the six screens are unrelated products sharing no
  // connector, so a model change that orphans a Snap/Align has nothing honest to remap to.
  'raspberrypi.screen': {
    params: () => ({ model: enumParam('Screen model', choiceOptionsOf('raspberrypi.screen')) }),
  },
  // TODO/core-060: the schema describes the record **as stored**. A record with no `type`
  // is the pre-core-060 shape and keeps today's schema exactly, so a saved condition or a
  // variable bound to its `spec` (`'m10 hex'`) still resolves. The Inspector and the edit
  // path read it through `normalize` first, so a user sees — and the first edit writes —
  // Type, Size, Length and Fit.
  'hardware.bolt': {
    normalize: normalizeBoltParams,
    reconcile: reconcileBoltEdit,
    dependsOn: (/** @type {string} */ param) => (param === 'spec' ? ['type'] : param === 'fit' ? ['type', 'spec'] : []),
    params: (params, tables) => {
      if (params.type === undefined) {
        // `fit` follows `spec`: `tables.boltSpecs[spec].fitDiameterMm` is what the recipe
        // looks the fit up in, so that row's keys *are* the valid fits for that spec.
        return {
          spec: enumParam('Spec', keyOptions(tables.boltSpecs)),
          length: mmParam('Length'),
          fit: enumParam('Fit', keyOptions(tables.boltSpecs[params.spec]?.fitDiameterMm)),
        }
      }
      // Size follows Type; Fit follows both, and a size with no fit data has no Fit field
      // at all — hidden, never guessed.
      const fits = fastenerRowOf(params, tables)?.fitDiameterMm
      return {
        type: enumParam('Type', FASTENER_TYPE_OPTIONS),
        spec: enumParam('Size', keyOptions(fastenerRowsOf(params.type, tables))),
        length: mmParam('Length'),
        ...(fits === undefined ? {} : { fit: enumParam('Fit', keyOptions(fits)) }),
      }
    },
  },
  'hardware.nut': {
    params: (_params, tables) => ({
      spec: enumParam('Spec', keyOptions(tables.nutSpecs)),
      fit: enumParam('Fit', keyOptions(tables.FIT_CLEARANCE_MM)),
    }),
  },
  'hardware.washer': {
    params: (_params, tables) => ({
      spec: enumParam('Spec', keyOptions(tables.washerSpecs)),
      fit: enumParam('Fit', keyOptions(tables.FIT_CLEARANCE_MM)),
    }),
  },
  'hardware.bearing': {
    params: (_params, tables) => ({ spec: enumParam('Spec', keyOptions(tables.bearingSpecs)) }),
  },
  // `clearLength` is optional and absent by default, so it is described only once a record
  // carries it: a schema param with no value would be an editable field the recipe never
  // asked for.
  'hardware.screw': {
    params: (params, tables) => ({
      spec: enumParam('Spec', keyOptions(tables.screwSpecs)),
      head: enumParam('Head', Object.freeze(SCREW_HEADS.map((head) => Object.freeze({ value: head, label: head })))),
      length: mmParam('Length'),
      ...(params.clearLength === undefined ? {} : { clearLength: mmParam('Clear length') }),
    }),
  },
  // TODO/ui-057: every gear's fields, from the catalogue. A record spelled in V1's names (or
  // `module`) is read, and first edited, in the canonical ones.
  ...Object.fromEntries(
    GEAR_OPS.map((op) => [
      op,
      {
        params: (/** @type {Record<string, any>} */ params) => gearParamSchema(op, params),
        normalize: (/** @type {Record<string, any>} */ params) => canonicalGearParams(op, params),
        reconcile: reconcileGearEdit,
      },
    ])
  ),
  // TODO/ui-080: every thread's fields, from the catalogue. A record is read with its size's
  // diameter and pitch filled in; an edit keeps the four consistent.
  ...Object.fromEntries(
    THREAD_OPS.map((op) => [
      op,
      {
        params: (/** @type {Record<string, any>} */ params) => threadParamSchema(op, params),
        normalize: (/** @type {Record<string, any>} */ params) => normalizeThreadParams(op, params),
        reconcile: (/** @type {Record<string, any>} */ params, /** @type {readonly string[]} */ changedKeys) =>
          reconcileThreadEdit(op, params, changedKeys),
        dependsOn: (/** @type {string} */ param) => (param === 'series' ? ['size'] : []),
      },
    ])
  ),
  // TODO/ui-165: a hinge's fields, only those its pin, nut and base use, at the value it builds with.
  ...Object.fromEntries(
    HINGE_OPS.map((op) => [
      op,
      { params: (/** @type {Record<string, any>} */ params) => hingeParamSchema(op, params), dependsOn: hingeChoiceDependencies },
    ])
  ),
})

/**
 * Which of a composite's params may be edited after placement, and how — the
 * registry-driven schema the Inspector's dropdowns and `src/core/paramEdit.js`'s
 * validation both read (`TODO/ui-052`).
 *
 * @param {string} op
 * @param {Record<string, any>} [params] The params as they will be **after** the edit,
 *   so a dependent option list (a bolt's `fit`) is the one for the new `spec`.
 * @param {ParamTables} [tables] Size tables; the real ones by default.
 * @returns {Readonly<Record<string, ParamSchema>>} Empty for a native op and for a
 *   composite nobody has described — which is what keeps it read-only.
 */
export function paramOptions(op, params = {}, tables = PARAM_TABLES) {
  const entry = PARAM_SCHEMAS[op]
  if (!entry) return runtimeParamSchema(op)
  return Object.freeze(entry.params(params ?? {}, tables))
}

/**
 * The other params that decide whether a choice field exists and what it offers (a bolt's
 * Size follows its Type). What a condition on `param` needs resolved besides `param` itself
 * (`TODO/core-115`).
 *
 * @param {string} op
 * @param {string} param
 * @returns {readonly string[]}
 */
export function choiceDependencies(op, param) {
  return PARAM_SCHEMAS[op]?.dependsOn?.(param) ?? []
}

/**
 * A record's params read in the op's current shape (`TODO/core-060`): a legacy
 * `{ spec: 'm10 hex' }` bolt reads as `{ type: 'hex', spec: 'm10' }`. Every other op, and
 * any params already current, come back as the same object. Reading never rewrites the
 * record; only an edit writes the current shape back.
 *
 * @param {string} op
 * @param {Record<string, any>} params
 * @returns {Record<string, any>}
 */
export function normalizedParams(op, params) {
  const normalize = PARAM_SCHEMAS[op]?.normalize
  return normalize === undefined ? params : normalize(params)
}

/**
 * After an edit, bring the params the edit did not name back in line with the ones it
 * did — a fastener's Type change that strands its Size or Fit (`TODO/core-060`). Ops with
 * nothing to reconcile, and any value the edit names itself, come back unchanged.
 *
 * @param {string} op
 * @param {Record<string, any>} params The complete params after the change.
 * @param {readonly string[]} changedKeys
 * @param {ParamTables} [tables]
 * @returns {Record<string, any>}
 */
export function reconcileParamEdit(op, params, changedKeys, tables = PARAM_TABLES) {
  const reconcile = PARAM_SCHEMAS[op]?.reconcile
  return reconcile === undefined ? params : reconcile(params, changedKeys, tables)
}

/**
 * A user part's exposed numbers (`TODO/ui-055`), read off its runtime entry. Empty for
 * anything else — a native op, an undescribed composite, a part that exposes nothing —
 * which is what keeps those read-only.
 *
 * @param {string} op
 * @returns {Readonly<Record<string, ParamSchema>>}
 */
function runtimeParamSchema(op) {
  const schema = op.startsWith(RUNTIME_OP_PREFIX) ? runtimeEntries.get(op)?.paramSchema : undefined
  return schema ?? Object.freeze({})
}

/**
 * The params an edit may write that are not schema fields: a gear's nested Shaft & hub
 * features (`TODO/ui-057`). The recipe itself validates them.
 *
 * @param {string} op
 * @returns {readonly string[]}
 */
export function structuredParamsOf(op) {
  return Object.hasOwn(GEAR_STRUCTURED_PARAMS, op) ? GEAR_STRUCTURED_PARAMS[op] : Object.freeze([])
}

/**
 * The number params that may be added before the record, and so {@link paramOptions}, lists
 * them: a spur gear's relief groove (`TODO/ai-054`).
 *
 * @param {string} op
 * @returns {Readonly<Record<string, string>>} Each param's name to its description.
 */
export function addableParamsOf(op) {
  return Object.hasOwn(GEAR_ADDABLE_PARAMS, op) ? GEAR_ADDABLE_PARAMS[op] : Object.freeze({})
}

/**
 * Whether a composite has any editable param at all — the Inspector's and the History
 * row's single yes/no.
 *
 * @param {string} op
 * @returns {boolean}
 */
export function hasEditableParams(op) {
  return PARAM_SCHEMAS[op] !== undefined || Object.keys(runtimeParamSchema(op)).length > 0
}

/**
 * The recipe's real part renames between variants, for a Remap suggestion. Empty when
 * the recipe declares none — the dialog then suggests nothing rather than guessing.
 *
 * @param {string} op
 * @returns {Readonly<Record<string, string>>}
 */
export function partAliasesOf(op) {
  return PARAM_SCHEMAS[op]?.partAliases ?? Object.freeze({})
}

/**
 * The recipes whose hidden hole parts **drill** (`TODO/core-064`): op → its drill part names.
 * A `boolean.subtract` that cuts with only drill parts of one body leaves that body in the
 * scene — the rule itself is `src/core/booleanConsumes.js`. Declared per recipe, never
 * guessed from a part's name, so a fastener's `tap` (scenario 5: the bolt is used up) and a
 * HAT's or a screen's holes keep today's behaviour until someone decides otherwise.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const DRILL_PARTS = Object.freeze({
  'raspberrypi.bplus': BPLUS_DRILL_PARTS,
  // TODO/core-074: a thread cutter's one (visible) part taps a body and stays, so one cutter
  // taps several — core-064's rule, re-run for a new tool part.
  'thread.hole': THREAD_HOLE_DRILL_PARTS,
  'thread.pair': THREAD_PAIR_DRILL_PARTS,
  // TODO/core-095: a hinge's keep-outs and bolt bore cut a person's bodies and leave the hinge.
  'hinge.butt': HINGE_DRILL_PARTS,
  'hinge.clevis': HINGE_DRILL_PARTS,
})

/**
 * The parts of `op`'s recipe that drill (`TODO/core-064`). Empty for every op that declares
 * none, so a cut with any of its parts consumes it, as every boolean always has.
 *
 * @param {string} op
 * @returns {readonly string[]}
 */
export function drillPartsOf(op) {
  return Object.hasOwn(DRILL_PARTS, op) ? DRILL_PARTS[op] : Object.freeze([])
}

/**
 * Is `part` a hidden keep-out volume of `op`'s recipe (`TODO/ai-047`)? A Subtract naming only
 * such parts cuts that volume and leaves the body in the scene, like a drill part. False for
 * every op that declares no keep-outs.
 *
 * @param {string} op
 * @param {string} part
 * @returns {boolean}
 */
export function isKeepOutPart(op, part) {
  return op === 'raspberrypi.bplus' && part.startsWith(BPLUS_KEEP_OUT_PREFIX)
}
