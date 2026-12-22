<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Section panel** (`TODO/FIND-ui-175`, moved by `ui-203`): axis, flip, the offset slider and its
 * unit-aware field (the same `offsetMm` the handle in the 3D view writes), "only selected" and Off.
 * It is mounted by `NavigationChrome.vue`, so it opens beside the navigation controls; the **Section**
 * button that opens it is in their mode row. At phone width it is the compact sheet, and **Fold**
 * shrinks it to the slider so the model stays visible. The state is the store's.
 */
import { computed } from 'vue'

import { useSectionViewStore } from '../../stores/sectionView.js'
import BaseButton from '../controls/BaseButton.vue'
import CheckboxRow from '../controls/CheckboxRow.vue'
import NumberField from '../controls/NumberField.vue'
import RangeInput from '../controls/RangeInput.vue'
import SegmentedToggle from '../controls/SegmentedToggle.vue'

const section = useSectionViewStore()

const AXIS_OPTIONS = [
  { value: 'x', label: 'X' },
  { value: 'y', label: 'Y' },
  { value: 'z', label: 'Z' },
]

const range = computed(() => section.range ?? [0, 0])
</script>

<template>
  <div v-if="section.on" class="section__panel" :class="{ 'section__panel--folded': section.folded }" data-testid="section-panel">
    <template v-if="!section.folded">
      <SegmentedToggle
        :model-value="section.axis"
        :options="AXIS_OPTIONS"
        label="Section axis"
        testid="section-axis"
        class="section__axis"
        @update:model-value="section.setAxis(/** @type {any} */ ($event))"
      />
      <BaseButton
        class="section__action"
        :variant="section.flipped ? 'primary' : 'default'"
        data-testid="section-flip"
        :aria-pressed="section.flipped ? 'true' : 'false'"
        title="Keep the other side"
        @click="section.flip()"
      >
        Flip
      </BaseButton>
    </template>
    <RangeInput
      class="section__slider"
      data-testid="section-offset"
      aria-label="Section offset"
      :min="range[0]"
      :max="range[1]"
      step="0.1"
      :value="section.offsetMm"
      @input="section.setOffset(Number(/** @type {HTMLInputElement} */ ($event.target).value))"
    />
    <template v-if="!section.folded">
      <NumberField
        :model-value="section.offsetMm"
        class="section__number"
        unit="mm"
        :step="0.5"
        live
        data-testid="section-offset-mm"
        @update:model-value="section.setOffset(/** @type {number} */ ($event))"
      />
      <CheckboxRow
        class="section__check"
        data-testid="section-selected-only"
        :checked="section.selectedOnly"
        @change="section.setSelectedOnly(/** @type {HTMLInputElement} */ ($event.target).checked)"
      >
        Only selected
      </CheckboxRow>
    </template>
    <div class="section__row">
      <BaseButton class="section__action section__fold" data-testid="section-fold" @click="section.toggleFolded()">
        {{ section.folded ? 'Expand' : 'Fold' }}
      </BaseButton>
      <BaseButton class="section__action" data-testid="section-off" @click="section.turnOff()">Off</BaseButton>
    </div>
  </div>
</template>

<style scoped>
/* Beside the navigation controls (`TODO/ui-203`): the cluster's own box is the positioning parent. */
.section__panel {
  position: absolute;
  left: calc(100% + var(--space-3));
  bottom: 0;
  z-index: calc(var(--z-canvas-overlay) + 4);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2);
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  width: 220px;
}

.section__action {
  min-height: var(--tap);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font: inherit;
  cursor: pointer;
}

.section__action[aria-pressed='true'] {
  background: var(--accent);
  color: var(--accent-contrast);
  border-color: var(--accent);
}

.section__row {
  display: flex;
  gap: var(--space-2);
}

.section__row .section__action {
  flex: 1;
}

.section__axis :deep([data-value='x']) {
  border-bottom: 3px solid var(--axis-x);
}
.section__axis :deep([data-value='y']) {
  border-bottom: 3px solid var(--axis-y);
}
.section__axis :deep([data-value='z']) {
  border-bottom: 3px solid var(--axis-z);
}

/* Phone: a compact three-row sheet, anchored from the top so the Inspector sheet that rises from the
   bottom edge when a body is selected never covers it. Fold shrinks it to the slider. */
@container viewport (max-width: 640px) {
  .section__panel {
    position: fixed;
    left: 12px;
    right: 12px;
    bottom: auto;
    top: 276px;
    width: auto;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-2);
  }
  .section__axis {
    grid-column: span 3;
  }
  .section__slider {
    grid-column: span 3;
  }
  .section__check {
    grid-column: span 2;
  }
  .section__row {
    display: contents;
  }
  .section__panel--folded .section__slider {
    grid-column: span 3;
  }
}
</style>
