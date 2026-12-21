<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Fillet / Chamfer** popover (`TODO/ui-027`, on its own since `TODO/ui-201`): its Face and Radius fields,
 * its commit and its error line. `OperationsToolbar.vue` owns the two buttons, their exactly-one gate and the
 * open/close state, and hands over the selected operand; it is mounted afresh on every open (keyed on `op`), so a
 * face or radius left over from a previous Fillet never carries over to another solid or to Chamfer.
 *
 * ## Fillet and Chamfer are a third shape (`TODO/ui-027`)
 *
 * `core-003` ported `modify.filletRim`/`modify.chamferRim` — rounding or bevelling the whole rim of one
 * axis-aligned **face**. Not an edge: this is the one fillet semantics `@jscad/modeling` can support at all (see
 * the `TODO/core-003` addendum in `docs/decisions/geometry-kernel.md`), and every label here says "face" for
 * exactly that reason.
 *
 * 1. **Exactly 1 operand — CLAUDE.md's own named example.** "A fillet on one edge... stays disabled unless
 *    exactly one applicable object is selected" is CLAUDE.md's literal wording for a single-object tool; both
 *    registry entries are `native(1, ...)`, a lone `inputs[0]`.
 * 2. **`supersedes`, not `consumes` — and unnamed.** The op edits the one solid it targets and replaces it in
 *    place, the same shape `src/core/transform.js`'s `translateRecord`/`rotateRecord` use, so the record
 *    targets/supersedes the selected solid's current terminal id, never `operands`/`consumes`. `TODO/ui-027`'s own
 *    Affected files note lists a `name` field; deliberately **not** followed, because `transform.js`'s "Why
 *    transform records are unnamed" section gives a specific, checked reason (`Body.name` reads from a lineage's
 *    *root* record only, so a name here is dead weight at best and, if this id is ever handed to `combine()`, a
 *    duplicate `group.js` does not deduplicate).
 * 3. **A runtime kernel-error display.** Fillet/Chamfer's registry entries validate a *value* — is this radius
 *    positive, and does it fit the solid it's aimed at (`fillet.js`'s `requireRadius`/`assertPrismaticBand`/
 *    `assertRadiusFits`) — and throw a real `Error` when it doesn't, so the message is shown here rather than left
 *    to the console.
 *
 * @module components/viewport/FilletChamferPopover
 */
import { computed, ref, toRaw } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import HelpButton from '../controls/HelpButton.vue'
import NumberField from '../controls/NumberField.vue'
import SelectInput from '../controls/SelectInput.vue'
import BaseBanner from '../display/BaseBanner.vue'
import BasePopover from '../layout/BasePopover.vue'

import { inPlaceRecord, operandFromSelection } from '../../core/operationRecords.js'
import { RIM_FACE_OPTIONS } from '../../core/timelineLabel.js'
import { userReason } from '../../core/userReason.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'

const props = defineProps({
  op: { type: /** @type {import('vue').PropType<'modify.filletRim' | 'modify.chamferRim'>} */ (String), required: true },
  /** The one selected operand, or `undefined` while there is none. */
  operand: { type: /** @type {import('vue').PropType<import('../../composables/useSelectedBody.js').SelectedOperand>} */ (Object), default: undefined },
})
const emit = defineEmits(['close'])

const documentStore = useDocumentStore()
const selection = useSelectionStore()

const title = computed(() => (props.op === 'modify.filletRim' ? 'Fillet' : 'Chamfer'))
const scopeNote = computed(
  () => `${props.op === 'modify.filletRim' ? 'Rounds' : 'Bevels'} the whole rim of the chosen face — not a single edge.`,
)

/** Face dropdown state — defaults to the first option, unlike Radius below. */
const faceOrientation = ref(RIM_FACE_OPTIONS[0].value)

/**
 * Radius (mm). No default — `modify.filletRim`/`chamferRim`'s registry entries have none either, so the commit
 * button stays disabled until a value is actually typed rather than silently committing a stale default.
 *
 * @type {import('vue').Ref<number | null>}
 */
const radiusMm = ref(/** @type {number | null} */ (null))

/** @type {import('vue').Ref<string | null>} */
const opError = ref(/** @type {string | null} */ (null))

const canCommit = computed(
  () => typeof radiusMm.value === 'number' && Number.isFinite(radiusMm.value) && radiusMm.value > 0,
)

/** Append the edit. A kernel rejection stays in the popover, so the value can be corrected. */
function commit() {
  const operand = props.operand
  if (!operand || !canCommit.value) return

  try {
    // Unnamed, `supersedes` the terminal record: `core/operationRecords.js`'s in-place rule.
    const record = inPlaceRecord(toRaw(documentStore.raw), props.op, operandFromSelection(operand), {
      radius: radiusMm.value,
      orientation: faceOrientation.value,
    })
    documentStore.append(record, { origin: 'local' })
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
    testid="fillet-chamfer-popover"
    :title="title"
    :data-op="op"
    @close="emit('close')"
  >
    <p class="ops__popover-note">{{ scopeNote }}</p>

    <label class="ops__popover-field">
      Face
      <SelectInput v-model="faceOrientation" data-testid="fillet-chamfer-face">
        <option v-for="choice in RIM_FACE_OPTIONS" :key="choice.value" :value="choice.value">
          {{ choice.label }}
        </option>
      </SelectInput>
    </label>

    <label class="ops__popover-field">
      Radius (mm)
      <NumberField v-model="radiusMm" unit="mm" :min="0" nullable live data-testid="fillet-chamfer-radius" />
    </label>

    <BaseBanner v-if="opError" class="ops__popover-error" role="alert" layout="box" tone="danger" data-testid="fillet-chamfer-error">{{ userReason(opError) }}</BaseBanner>

    <div class="ops__popover-actions">
      <BaseButton size="compact" fill data-testid="fillet-chamfer-cancel" @click="emit('close')">
        Cancel
      </BaseButton>
      <BaseButton size="compact" fill variant="primary" :disabled="!canCommit" data-testid="fillet-chamfer-commit" @click="commit">
        {{ title }}
      </BaseButton>
    </div>
    <HelpButton :topic="op === 'modify.filletRim' ? 'fillet' : 'chamfer'" class="ops__popover-help" />
  </BasePopover>
</template>

<style scoped src="./operationPopover.css"></style>
