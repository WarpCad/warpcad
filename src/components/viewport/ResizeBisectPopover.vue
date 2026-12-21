<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Enlarge / Fit / Bisect** popover (`TODO/ui-028`, on its own since `TODO/ui-201`): one frame, `data-op`
 * telling the three apart, with their fields, commit and error line. `OperationsToolbar.vue` owns the three
 * buttons, their exactly-one gate and the open/close state, and hands over the selected operand; it is mounted
 * afresh on every open (keyed on `op`), so every field starts at its default.
 *
 * ## Resize and Bisect are a fourth shape (`TODO/ui-028`)
 *
 * `core-019` ported `modify.enlarge`/`modify.fit`/`modify.bisect` — grow/shrink by a per-axis delta, resize to an
 * absolute per-axis target, and cut one solid into a two-part `negative`/`positive` group. All three are
 * `operandCount: 1`, so they share Fillet/Chamfer's exactly-1 gate.
 *
 * 1. **`supersedes`, not `consumes` — same reasoning as Fillet/Chamfer.** Enlarge and Fit replace the selected
 *    body's geometry in place; Bisect does too, even though what it replaces it *with* is a two-part group rather
 *    than another solid — `document.js`'s own module doc states `supersedes` says nothing about the *kind* of
 *    geometry on either side of it, only that one logical body's identity continues. No `name` on the record, for
 *    the identical reason `FilletChamferPopover.vue` gives.
 * 2. **Fit's `0`-means-unchanged sentinel gets a UI affordance, not a silent kernel match.** Each field defaults
 *    to the selected body's own *current* size on that axis (read from `documentStore.bodies`' own pre-computed
 *    `bounds`, never from raw kernel `geometry` — `stores/document.js`'s module doc keeps geometry out of this
 *    summary on purpose) rather than `0`, so an untouched field commits as a no-op scale without the user ever
 *    having typed the sentinel value by accident. A field the user *does* set to `0` still means "leave this axis
 *    alone" per `fit`'s own doc comment — the hint text says so, since typing `0` reads as "shrink to nothing" to
 *    anyone who hasn't read that kernel comment. Commit stays disabled until at least one field differs from its
 *    opening value, the same no-op guard Enlarge uses for a zero delta.
 * 3. **Bisect's axis is a dropdown, its offset has no default.** Free axis text would let a typo reach the kernel
 *    as a thrown error instead of a disabled control; `bisect`'s own doc comment flags `-0`-means-max-face as an
 *    easy convention to get backwards, which is why the offset field is left blank rather than pre-filled with a
 *    value that *looks* safe (`0`, which cuts at the minimum face, not the centre — `bisect` distinguishes an
 *    omitted offset from a literal `0`, and this popover never omits one).
 *
 * ## Angled Bisect (`TODO/ui-036`)
 *
 * `core-021` shipped `modify.bisect`'s tilted-cut-plane form (`angleDeg`/`rotateAxis`/`rotateOffsetMm`) at the
 * kernel level; the three extra fields are how it is reached, through the same commit path.
 *
 * 1. **Angle defaults to `0`, unlike every other field here.** Every other field (Offset, Rotate-offset) is
 *    deliberately left blank so a pre-filled value can never look like a safe default for something that isn't.
 *    Angle is the opposite case: `0` genuinely *is* "no tilt" — the exact falsy short-circuit `bisect()` itself
 *    applies — so defaulting to `0` is accurate, not a trap.
 * 2. **A falsy Angle must produce a record with the exact same shape as the straight cut** — only
 *    `axis`/`offsetMm`, no `angleDeg`/`rotateAxis`/`rotateOffsetMm` keys at all, not those three keys present
 *    with falsy values (`bisectParams`).
 * 3. **Rotate-axis's default follows the kernel's own per-cut-axis table** (`DEFAULT_ROTATE_AXIS`, imported from
 *    `group.js` rather than duplicated), and its dropdown only ever offers the two axes perpendicular to the
 *    current cut axis — the cut axis itself is never a legal tilt axis (`bisect()` throws on that combination by
 *    name). Changing the cut axis re-defaults Rotate-axis rather than leaving it stranded on a now-invalid value.
 * 4. **Rotate-offset has no default, same convention as the straight Offset field** — but unlike Offset, an unset
 *    Rotate-offset does not block Commit: the kernel's own default (the third axis's centre) is a real, sensible
 *    answer to "leave it alone." Left blank, it is *omitted* from `params`, not sent as `0` or `null` —
 *    `bisect`'s doc comment distinguishes an omitted `rotateOffsetMm` (centre) from a literal `0` (the minimum
 *    face).
 *
 * @module components/viewport/ResizeBisectPopover
 */
import { computed, reactive, ref, toRaw, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import CheckboxRow from '../controls/CheckboxRow.vue'
import HelpButton from '../controls/HelpButton.vue'
import NumberField from '../controls/NumberField.vue'
import SelectInput from '../controls/SelectInput.vue'
import BaseBanner from '../display/BaseBanner.vue'
import BasePopover from '../layout/BasePopover.vue'

import { DEFAULT_ROTATE_AXIS } from '../../core/kernel/group.js'
import { bisectParams, inPlaceRecord, operandFromSelection } from '../../core/operationRecords.js'
import { userReason } from '../../core/userReason.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'

/** @typedef {'x' | 'y' | 'z'} Axis */

const props = defineProps({
  op: { type: /** @type {import('vue').PropType<'modify.enlarge' | 'modify.fit' | 'modify.bisect'>} */ (String), required: true },
  /** The one selected operand, or `undefined` while there is none. */
  operand: { type: /** @type {import('vue').PropType<import('../../composables/useSelectedBody.js').SelectedOperand>} */ (Object), default: undefined },
})
const emit = defineEmits(['close'])

const documentStore = useDocumentStore()
const selection = useSelectionStore()

/** @type {ReadonlyArray<Axis>} */
const AXES = Object.freeze(['x', 'y', 'z'])

/** The commit button's label. */
const LABELS = Object.freeze({ 'modify.enlarge': 'Enlarge', 'modify.fit': 'Fit', 'modify.bisect': 'Bisect' })

/** Enlarge's per-axis delta (mm) — 0 is a no-op. */
const enlargeDeltaMm = reactive(/** @type {Record<Axis, number>} */ ({ x: 0, y: 0, z: 0 }))

/**
 * The selected body's *current* size per axis (mm), from the store summary's `bounds` — not its creation params,
 * which can be stale on a moved or resized body.
 *
 * @returns {Record<Axis, number>}
 */
function currentSizeMm() {
  const body = documentStore.bodies.find((candidate) => candidate.id === props.operand?.rootId)
  const [min, max] = body?.bounds ?? [
    [0, 0, 0],
    [0, 0, 0],
  ]
  return { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] }
}

/**
 * Fit's per-axis target size (mm). `fitOpenedSizeMm` is a frozen snapshot of the same opening value, used only to
 * detect whether anything was actually changed.
 */
const fitOpenedSizeMm = currentSizeMm()
const fitSizeMm = reactive({ ...fitOpenedSizeMm })

/** Fit's aspect-ratio checkbox — unchecked on every open. */
const fitKeepAspectRatio = ref(false)

/** Bisect's cut axis. */
const bisectAxis = ref(/** @type {Axis} */ (AXES[0]))

/**
 * Bisect's offset (mm). No default: `bisect` treats an omitted offset as "cut at the centre" and a literal `0` as
 * "cut at the minimum face", so this popover never pre-fills either.
 *
 * @type {import('vue').Ref<number | null>}
 */
const bisectOffsetMm = ref(/** @type {number | null} */ (null))

/** Bisect's tilt angle, degrees. `0` is "no tilt". */
const bisectAngleDeg = ref(/** @type {number | null} */ (0))

/** Bisect's tilt axis — the world axis the cut plane rotates about. */
const bisectRotateAxis = ref(/** @type {Axis} */ (DEFAULT_ROTATE_AXIS[bisectAxis.value]))

/** The two axes perpendicular to the cut axis, the only legal tilt axes. */
const bisectRotateAxisOptions = computed(() => AXES.filter((axis) => axis !== bisectAxis.value))

// Changing the cut axis can strand Rotate-axis on the new cut axis, so it is re-defaulted to the kernel's table
// every time, and "leaving it alone" always reproduces the documented common case.
watch(bisectAxis, (axis) => {
  bisectRotateAxis.value = /** @type {Axis} */ (DEFAULT_ROTATE_AXIS[axis])
})

/**
 * Bisect's tilt hinge position along the third axis (mm). Left blank it is *omitted* from the record, so the
 * kernel's own default (that axis's centre) applies.
 *
 * @type {import('vue').Ref<number | null>}
 */
const bisectRotateOffsetMm = ref(/** @type {number | null} */ (null))

/** @type {import('vue').Ref<string | null>} */
const opError = ref(/** @type {string | null} */ (null))

const canCommit = computed(() => {
  if (props.op === 'modify.enlarge') {
    return [enlargeDeltaMm.x, enlargeDeltaMm.y, enlargeDeltaMm.z].some(
      (value) => typeof value === 'number' && Number.isFinite(value) && value !== 0,
    )
  }
  if (props.op === 'modify.fit') {
    const values = [fitSizeMm.x, fitSizeMm.y, fitSizeMm.z]
    if (!values.every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)) {
      return false
    }
    // A no-op guard, mirroring Enlarge's "at least one non-zero".
    return fitSizeMm.x !== fitOpenedSizeMm.x || fitSizeMm.y !== fitOpenedSizeMm.y || fitSizeMm.z !== fitOpenedSizeMm.z
  }
  // modify.bisect
  return typeof bisectOffsetMm.value === 'number' && Number.isFinite(bisectOffsetMm.value)
})

/**
 * The record's `params` for the open op.
 *
 * @returns {Record<string, any>}
 */
function paramsForOp() {
  if (props.op === 'modify.enlarge') {
    // A per-axis `[x, y, z]` vector — deliberately not the scalar `group.snap`'s identically-named `deltaMm`
    // param takes (`registry.js`'s own comment on the naming collision).
    return { deltaMm: [enlargeDeltaMm.x, enlargeDeltaMm.y, enlargeDeltaMm.z] }
  }
  if (props.op === 'modify.fit') {
    return { sizeMm: [fitSizeMm.x, fitSizeMm.y, fitSizeMm.z], keepAspectRatio: fitKeepAspectRatio.value }
  }
  return bisectParams({
    axis: bisectAxis.value,
    offsetMm: bisectOffsetMm.value,
    angleDeg: bisectAngleDeg.value,
    rotateAxis: bisectRotateAxis.value,
    rotateOffsetMm: bisectRotateOffsetMm.value,
  })
}

/** Append the edit. A kernel rejection stays in the popover, so the value can be corrected. */
function commit() {
  const operand = props.operand
  if (!operand || !canCommit.value) return

  try {
    // Unnamed, `supersedes` the terminal record — the same in-place rule as Fillet/Chamfer.
    documentStore.append(inPlaceRecord(toRaw(documentStore.raw), props.op, operandFromSelection(operand), paramsForOp()), { origin: 'local' })
  } catch (error) {
    opError.value = error instanceof Error ? error.message : String(error)
    return
  }

  // `supersedes` keeps the lineage root valid, so the same body stays selected.
  selection.select(operand.rootId)
  emit('close')
}
</script>

<template>
  <BasePopover
    open
    modal
    draggable
    :teleport="false"
    :drag-key="op"
    class="ops__popover"
    testid="resize-popover"
    title="Enlarge, fit or bisect"
    :data-op="op"
    @close="emit('close')"
  >
    <template v-if="op === 'modify.enlarge'">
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

    <template v-else-if="op === 'modify.fit'">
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
      <CheckboxRow compact class="ops__checkbox" v-model="fitKeepAspectRatio" data-testid="resize-fit-keep-aspect">
        Keep aspect ratio
      </CheckboxRow>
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

      <!-- Angled Bisect (TODO/ui-036): tilts the cut plane instead of leaving it perpendicular to Axis. Angle at
           0 (its own default) collapses to exactly the straight cut above, down to the record's own shape. -->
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

    <BaseBanner v-if="opError" class="ops__popover-error" role="alert" layout="box" tone="danger" data-testid="resize-error">{{ userReason(opError) }}</BaseBanner>

    <div class="ops__popover-actions">
      <BaseButton size="compact" fill data-testid="resize-cancel" @click="emit('close')">
        Cancel
      </BaseButton>
      <BaseButton size="compact" fill variant="primary" :disabled="!canCommit" data-testid="resize-commit" @click="commit">
        {{ LABELS[op] }}
      </BaseButton>
    </div>
    <HelpButton :topic="op === 'modify.bisect' ? 'bisect' : 'resize'" class="ops__popover-help" />
  </BasePopover>
</template>

<style scoped src="./operationPopover.css"></style>
