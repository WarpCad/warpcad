<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Mirror** popover (`TODO/ui-039`, on its own since `TODO/ui-201`): the axis plane, its position, the
 * commit and the error line. `OperationsToolbar.vue` owns the button, its exactly-one gate and the open/close
 * state, and hands over the selected operand; it is mounted afresh on every open, so both fields start over.
 *
 * ## Mirror adds a body rather than editing one
 *
 * Deliberately **not** `supersedes`-based, unlike every other exactly-one control on the toolbar (Fillet,
 * Chamfer, Enlarge, Fit, Bisect): those edit one body in place, so the lineage root — and the selection — stay
 * valid. Mirror appends a record with `target` and *neither* `supersedes` nor `consumes`, which `document.js`
 * treats as a brand-new lineage root: the source body is untouched and a second one appears (`core-028`'s
 * retirement note). The new body is then selected, matching a library drop and a boolean result.
 *
 * @module components/viewport/MirrorPopover
 */
import { ref, toRaw } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import HelpButton from '../controls/HelpButton.vue'
import NumberField from '../controls/NumberField.vue'
import SelectInput from '../controls/SelectInput.vue'
import BaseBanner from '../display/BaseBanner.vue'
import BasePopover from '../layout/BasePopover.vue'

import { mirrorRecord, operandFromSelection } from '../../core/operationRecords.js'
import { userReason } from '../../core/userReason.js'
import { useDocumentStore } from '../../stores/document.js'
import { useSelectionStore } from '../../stores/selection.js'

/** @typedef {'x' | 'y' | 'z'} Axis */

const props = defineProps({
  /** The one selected operand, or `undefined` while there is none. */
  operand: { type: /** @type {import('vue').PropType<import('../../composables/useSelectedBody.js').SelectedOperand>} */ (Object), default: undefined },
})
const emit = defineEmits(['close'])

const documentStore = useDocumentStore()
const selection = useSelectionStore()

/** @type {ReadonlyArray<Axis>} */
const AXES = Object.freeze(['x', 'y', 'z'])

/** The mirror plane's normal. */
const mirrorAxis = ref(/** @type {Axis} */ (AXES[0]))

/**
 * Where the mirror plane sits along {@link mirrorAxis}, mm. Defaults to `0` (the world plane), not blank: a blank
 * value falls back to the body's own centre in the kernel, and a symmetric body mirrored about its own centre
 * lands exactly on itself, so a default of "centre" would make the first commit look like nothing happened
 * (`core-028`'s retirement note). Blank stays reachable on purpose — it is how a user asks for the centre.
 */
const mirrorPlaneMm = ref(/** @type {number | null} */ (0))

/** @type {import('vue').Ref<string | null>} */
const opError = ref(/** @type {string | null} */ (null))

/** Append the copy and select it. A rejection stays in the popover. */
function commit() {
  const operand = props.operand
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
  emit('close')
}
</script>

<template>
  <BasePopover
    open
    modal
    draggable
    :teleport="false"
    drag-key="transform.mirror"
    class="ops__popover"
    testid="mirror-popover"
    title="Mirror"
    data-op="transform.mirror"
    @close="emit('close')"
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
    <BaseBanner v-if="opError" class="ops__popover-error" role="alert" layout="box" tone="danger" data-testid="mirror-error">{{ userReason(opError) }}</BaseBanner>
    <div class="ops__popover-actions">
      <BaseButton size="compact" fill data-testid="mirror-cancel" @click="emit('close')">
        Cancel
      </BaseButton>
      <BaseButton size="compact" fill variant="primary" data-testid="mirror-commit" @click="commit">
        Mirror
      </BaseButton>
    </div>
    <HelpButton topic="mirror" class="ops__popover-help" />
  </BasePopover>
</template>

<style scoped src="./operationPopover.css"></style>
