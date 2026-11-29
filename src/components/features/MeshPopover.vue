<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Mesh** popover (`TODO/ui-058`): two selected gears, and the second moved onto the
 * first's mesh position. `OperationsToolbar.vue` owns the button, the open/close toggle, the
 * frame, the backdrop and Escape; this owns everything inside, as `AlignPopover.vue` does.
 *
 * - **Roles.** The first-picked gear is the anchor and does not move; the second-picked one
 *   moves. **Swap** turns that round here only — the selection is left as it is.
 * - **Why not.** `core/gear/meshOperation.js`'s `planMesh` carries `mesh.compatibility()`'s
 *   reasons verbatim, plus its own refusals (a tilted gear, a bevel gear, two parts of one
 *   set); any error disables **Mesh** rather than moving a gear wrongly.
 * - **Feedback.** The centre distance and the signed ratio show before and after; a commit is
 *   one record, one undo step, labelled `Mesh <moving> to <anchor>`; the selection is unchanged.
 *   The popover stays open, reading "Meshed" once nothing is left to move.
 *
 * @module components/features/MeshPopover
 */
import { computed, ref, toRaw, watch } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import HelpButton from '../controls/HelpButton.vue'
import NumberField from '../controls/NumberField.vue'
import PopoverGrip from '../viewport/PopoverGrip.vue'

import { useSelectedOperands } from '../../composables/useSelectedBody.js'
import { meshLabel, meshRatioLabel, meshRecord, planMesh } from '../../core/gear/meshOperation.js'
import { useDocumentStore } from '../../stores/document.js'

const documentStore = useDocumentStore()
const operands = useSelectedOperands()

/** Swap: the second-picked gear becomes the anchor. Local to this opening of the popover. */
const swapped = ref(false)

const anchor = computed(() => operands.value[swapped.value ? 1 : 0] ?? null)
const moving = computed(() => operands.value[swapped.value ? 0 : 1] ?? null)

/** The pair's total play, mm; starts at what the gears are cut with. */
const backlashMm = ref(/** @type {number | null} */ (null))
/** Once typed into, the field keeps the user's value. */
const backlashTouched = ref(false)
const keepDirection = ref(true)
const alignPhase = ref(true)

/** The last commit's rejection, or `null`. */
const opError = ref(/** @type {string | null} */ (null))

const plan = computed(() => {
  void documentStore.version
  if (!anchor.value || !moving.value) return null
  return planMesh(toRaw(documentStore.raw), anchor.value, moving.value, {
    backlashMm: backlashTouched.value ? backlashMm.value : null,
    keepDirection: keepDirection.value,
    alignPhase: alignPhase.value,
  })
})

// The field shows the gears' own play until it is typed into.
watch(
  () => plan.value?.cutBacklashMm,
  (cut) => {
    if (!backlashTouched.value && typeof cut === 'number') backlashMm.value = Number(cut.toFixed(3))
  },
  { immediate: true },
)

/** @param {number | null} value */
function onBacklash(value) {
  backlashMm.value = value
  backlashTouched.value = true
}

/** At most three decimals, no trailing zeros. */
const mm = (/** @type {number} */ value) => String(Number(value.toFixed(3)))

const distance = computed(() => (typeof plan.value?.centerDistanceMm === 'number' ? mm(plan.value.centerDistanceMm) : null))
const ratio = computed(() => (plan.value && plan.value.canMesh ? meshRatioLabel(plan.value.ratio) : null))
const canCommit = computed(() => Boolean(plan.value?.canMesh) && !plan.value?.alreadyMeshed)

/** Keep direction means nothing for a rack pair, Align phase nothing for a rack that moves. */
const rackPair = computed(() => plan.value?.pairType === 'rack')
const movingRack = computed(() => Boolean(plan.value?.movingIsRack))

function swap() {
  swapped.value = !swapped.value
  opError.value = null
}

/** Append the one Mesh record, built against the document as it is at this moment. */
function commit() {
  if (!anchor.value || !moving.value) return
  const raw = toRaw(documentStore.raw)
  const current = planMesh(raw, anchor.value, moving.value, {
    backlashMm: backlashTouched.value ? backlashMm.value : null,
    keepDirection: keepDirection.value,
    alignPhase: alignPhase.value,
  })
  try {
    const record = meshRecord(raw, current)
    // One record, one local undo step, named for the Undo button and History.
    if (record) documentStore.appendAll([record], { origin: 'local', label: meshLabel(current) })
    opError.value = null
  } catch (error) {
    opError.value = error instanceof Error ? error.message : String(error)
  }
}
</script>

<template>
  <div class="mesh-popover" data-testid="mesh-popover" :data-can-mesh="canCommit ? 'true' : 'false'">
    <PopoverGrip />
    <div class="mesh-popover__roles">
      <p class="mesh-popover__operands" data-testid="mesh-operands">
        Moving <strong data-testid="mesh-operand-moving">{{ moving?.label }}</strong> to mesh with
        <strong data-testid="mesh-operand-anchor">{{ anchor?.label }}</strong>, which stays put.
      </p>
      <BaseButton data-testid="mesh-swap" title="Swap which gear moves" aria-label="Swap which gear moves" @click="swap">
        ⇅ Swap
      </BaseButton>
    </div>

    <ul v-if="plan && plan.reasons.length > 0" class="mesh-popover__reasons" data-testid="mesh-reasons" aria-live="polite">
      <li
        v-for="reason in plan.reasons"
        :key="`${reason.code}:${reason.message}`"
        :data-code="reason.code"
        :data-severity="reason.severity"
        class="mesh-popover__reason"
      >
        <span v-if="reason.severity === 'warning'" class="mesh-popover__reason-tag">Check: </span>{{ reason.message }}
      </li>
    </ul>

    <p v-if="distance !== null" class="mesh-popover__readout" data-testid="mesh-readouts">
      <span data-testid="mesh-centre-distance" :data-mm="distance">Centre distance {{ distance }} mm</span>
      ·
      <span data-testid="mesh-ratio">Ratio {{ ratio }}</span>
    </p>

    <label class="mesh-popover__field">
      Backlash (mm)
      <NumberField
        :model-value="backlashMm"
        unit="mm"
        :min="0"
        :step="0.05"
        nullable
        live
        data-testid="mesh-backlash"
        @update:model-value="onBacklash"
      />
    </label>
    <p class="mesh-popover__hint">The play between the teeth. It starts at what the two gears are cut with; more spreads the shafts apart.</p>

    <label class="mesh-popover__check" :title="rackPair ? 'A pinion always meets a rack square across it' : 'Off: put the moving gear on the anchor’s +X side'">
      <input v-model="keepDirection" type="checkbox" :disabled="rackPair" data-testid="mesh-keep-direction" />
      Keep direction
    </label>
    <label class="mesh-popover__check" :title="movingRack ? 'A rack slides along itself to mesh' : 'Off: the moving gear keeps its turn'">
      <input v-model="alignPhase" type="checkbox" :disabled="movingRack" data-testid="mesh-align-phase" />
      Align phase
    </label>

    <p v-if="plan?.alreadyMeshed" class="mesh-popover__status" data-testid="mesh-status" role="status">
      Meshed — nothing left to move. Dragging either gear afterwards un-meshes them.
    </p>
    <p v-if="opError" class="mesh-popover__error" data-testid="mesh-error">{{ opError }}</p>

    <BaseButton variant="primary" fill :disabled="!canCommit" data-testid="mesh-commit" @click="commit">Mesh</BaseButton>

    <HelpButton topic="mesh" class="mesh-popover__help" />
  </div>
</template>

<style scoped>
/* The frame (fixed position, width, scroll, glass) is `.ops__popover`, passed in by
   `OperationsToolbar.vue`; only the inside is styled here. */

.mesh-popover__help {
  position: absolute;
  top: 0;
  right: 0;
}

.mesh-popover__roles {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding-right: var(--space-8);
}

.mesh-popover__operands {
  flex: 1;
  margin: 0;
  font-size: var(--text-size-xs);
  line-height: 1.4;
  color: var(--text-2);
  overflow-wrap: anywhere;
}

.mesh-popover__operands strong {
  color: var(--text-1);
  font-weight: var(--weight-bold);
}

.mesh-popover__reasons {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: var(--space-3) var(--space-4);
  list-style: none;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
}

.mesh-popover__reason {
  font-size: var(--text-size-xs);
  line-height: 1.4;
  color: var(--text-1);
}

.mesh-popover__reason[data-severity='warning'] {
  color: var(--text-2);
}

.mesh-popover__reason-tag {
  font-weight: var(--weight-bold);
}

.mesh-popover__readout {
  margin: 0;
  font-size: var(--text-size-sm);
  color: var(--text-1);
  font-variant-numeric: tabular-nums;
}

.mesh-popover__field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  font-size: var(--text-size-xs);
  color: var(--text-2);
}

.mesh-popover__hint {
  margin: 0;
  font-size: var(--text-size-2xs);
  line-height: 1.3;
  color: var(--text-3);
}

/* A whole 44 px row is the tap target, not the 16 px box. */
.mesh-popover__check {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--tap);
  font-size: var(--text-size-sm);
  color: var(--text-1);
  cursor: pointer;
  touch-action: manipulation;
}

.mesh-popover__check input {
  width: 18px;
  height: 18px;
  margin: 0;
  cursor: pointer;
}

.mesh-popover__check:has(input:disabled) {
  opacity: 0.45;
  cursor: not-allowed;
}

.mesh-popover__status {
  margin: 0;
  font-size: var(--text-size-xs);
  line-height: 1.4;
  color: var(--text-2);
}

/* Same neutral treatment as the toolbar's other popover errors: no danger token exists. */
.mesh-popover__error {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font-size: var(--text-size-xs);
  line-height: 1.4;
}
</style>
