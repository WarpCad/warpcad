<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Section** button, its panel and its chip (`TODO/FIND-ui-175`): navigation chrome under the
 * view cube, because a section changes the view and not the geometry. The button turns the cut on
 * and off; the panel picks the axis, flips the side kept, moves the plane (slider and unit-aware
 * number field, which write the same `offsetMm` as the handle dragged in the 3D view) and limits the
 * cut to the selected bodies. **Esc** and **Shift+S** are the keyboard routes.
 *
 * At phone width the panel is a bottom sheet above the navigation pad, with 44 px controls, and
 * folds to just the slider so the model stays visible. The state is the store's; nothing here
 * touches the document.
 */
import { computed } from 'vue'

import { useOverlayStack } from '../../composables/useOverlayStack.js'
import { isTextEntry } from '../../composables/textEntry.js'
import { useSectionViewStore } from '../../stores/sectionView.js'
import { useSplitSheetStore } from '../../stores/splitSheet.js'
import NumberField from '../controls/NumberField.vue'
import SegmentedToggle from '../controls/SegmentedToggle.vue'
import { onBeforeUnmount, onMounted } from 'vue'

const props = defineProps({
  /** Disabled while the sketch editor owns the view. */
  disabled: { type: Boolean, default: false },
})

const section = useSectionViewStore()
const split = useSplitSheetStore()

const AXIS_OPTIONS = [
  { value: 'x', label: 'X' },
  { value: 'y', label: 'Y' },
  { value: 'z', label: 'Z' },
]

const blockedReason = computed(() => {
  if (props.disabled) return 'Section is unavailable while sketching'
  if (!section.hasBodies) return 'Add a body to cut it open'
  if (split.isOpen) return 'Close the Split sheet to use Section'
  return ''
})

const title = computed(() => blockedReason.value || 'Cut the model open (Shift+S)')

function toggle() {
  if (blockedReason.value) return
  section.toggle()
}

useOverlayStack(
  () => section.on,
  () => section.turnOff(),
  { persistent: true },
)

/** @param {KeyboardEvent} event */
function onKeydown(event) {
  if (event.key !== 'S' || !event.shiftKey) return
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return
  if (isTextEntry(event.target)) return
  if (!section.on && blockedReason.value) return
  event.preventDefault()
  section.toggle()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

const range = computed(() => section.range ?? [0, 0])
</script>

<template>
  <div class="section" data-testid="section-control">
   <div class="section__stack">
    <button
      type="button"
      class="section__btn"
      :class="{ 'section__btn--sketching': disabled && !section.on }"
      data-testid="section-toggle"
      :aria-pressed="section.on ? 'true' : 'false'"
      :disabled="blockedReason !== '' && !section.on"
      :title="title"
      :aria-label="title"
      @click="toggle"
    >
      Section
    </button>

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
        <button
          type="button"
          class="section__action"
          data-testid="section-flip"
          :aria-pressed="section.flipped ? 'true' : 'false'"
          title="Keep the other side"
          @click="section.flip()"
        >
          Flip
        </button>
      </template>
      <input
        class="section__slider"
        type="range"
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
        <label class="section__check">
          <input
            type="checkbox"
            data-testid="section-selected-only"
            :checked="section.selectedOnly"
            @change="section.setSelectedOnly(/** @type {HTMLInputElement} */ ($event.target).checked)"
          />
          Only selected
        </label>
      </template>
      <div class="section__row">
        <button type="button" class="section__action section__fold" data-testid="section-fold" @click="section.toggleFolded()">
          {{ section.folded ? 'Expand' : 'Fold' }}
        </button>
        <button type="button" class="section__action" data-testid="section-off" @click="section.turnOff()">Off</button>
      </div>
    </div>
   </div>
    <p v-if="section.chip" class="section__chip" data-testid="section-chip" role="status">{{ section.chip }}</p>
  </div>
</template>

<style scoped>
.section {
  display: contents;
}

.section__stack {
  position: absolute;
  top: 190px;
  right: 12px;
  width: 96px;
  z-index: calc(var(--z-canvas-overlay) + 4);
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-2);
}

.section__btn,
.section__action {
  min-height: var(--tap);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font: inherit;
  cursor: pointer;
}

.section__btn[aria-pressed='true'],
.section__action[aria-pressed='true'] {
  background: var(--accent);
  color: var(--accent-contrast);
  border-color: var(--accent);
}

.section__btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.section__chip {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  padding: var(--space-2) var(--space-5);
  border-radius: var(--radius-pill);
  background: var(--surface-1);
  border: 1px solid var(--accent);
  color: var(--text-1);
  font-size: var(--text-size-sm);
  pointer-events: none;
  z-index: calc(var(--z-canvas-overlay) + 4);
}

.section__panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2);
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  width: 220px;
  align-self: flex-end;
}

.section__slider {
  width: 100%;
  min-height: var(--tap);
}

.section__row {
  display: flex;
  gap: var(--space-2);
}

.section__row .section__action {
  flex: 1;
}

.section__check {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--tap);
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

/* Phone: a compact three-row sheet under the Section button, so the Inspector sheet that rises
   from the bottom edge when a body is selected never covers it. Anchored from the top for the same
   reason. Fold shrinks it to the slider so the model stays visible. */
@container viewport (max-width: 640px) {
  /* While sketching the button can do nothing, and it sat on the drawing area (`TODO/testing-062`). */
  .section__btn--sketching {
    display: none;
  }
  .section__panel {
    position: fixed;
    left: 12px;
    right: 12px;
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
