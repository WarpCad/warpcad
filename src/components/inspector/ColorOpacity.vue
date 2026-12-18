<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Color section's opacity row (`TODO/ui-174`): an **Opacity** slider from 10 % to 100 % with
 * its readout, and a one-tap **See-through** chip for the common case.
 *
 * The slider works as the colour picker above it does: `input` previews on the mesh and writes
 * nothing, `change` (release, or each key press) writes one `style.recolor` record, one Undo
 * step. The chip writes at once. What colour goes with the alpha is `useColorCommands`' business
 * (`core/colorOverride.js`'s `opacityOverrideOf`: none, for a body with no colour of its own,
 * `TODO/FIND-ai-073`), never this component's. `themeColor` only paints the drag's preview.
 *
 * A **hidden** part has the control off: a shown hidden part is always drawn at one fixed faint
 * opacity (`TODO/ui-047`), so the slider would look live and change nothing on screen.
 */
import { computed, useId } from 'vue'

import { OPACITY_STEP_PERCENT, MIN_OPACITY, SEE_THROUGH_ALPHA, opacityFromPercent } from '../../core/colorOverride.js'
import { useColorCommands } from '../../composables/useColorCommands.js'
import { useColorPreviewStore } from '../../stores/colorPreview.js'
import { useDocumentStore } from '../../stores/document.js'
import BaseButton from '../controls/BaseButton.vue'

const props = defineProps({
  /** Lineage-root id of the selected body. */
  bodyId: { type: String, required: true },
  /** The drilled-into part, or omitted for the whole body. */
  subPart: { type: String, default: undefined },
  /** What the slider names itself after: the body's or the part's name. */
  name: { type: String, required: true },
  /** `0xRRGGBB` the theme draws an uncoloured body in: the colour on screen when nothing else is. */
  themeColor: { type: Number, required: true },
  /** The drilled-into part is a hidden one. */
  hidden: { type: Boolean, default: false },
})

const commands = useColorCommands()
const preview = useColorPreviewStore()
const documentStore = useDocumentStore()
const sliderId = useId()

/** The opacity the document draws this key at. */
const committed = computed(() => {
  // The document itself is not reactive; its summaries are what change with it.
  void documentStore.bodies
  return commands.screenPaint(props.bodyId, props.subPart, props.themeColor)?.colorAlpha ?? 1
})

/** What is on screen: the running preview, else the document. */
const alpha = computed(() =>
  preview.isActive && preview.bodyId === props.bodyId && preview.subPart === (props.subPart ?? '')
    ? preview.colorAlpha
    : committed.value
)
const percent = computed(() => Math.round(alpha.value * 100))

/** @param {Event} event */
const alphaOf = (event) => opacityFromPercent(Number(/** @type {HTMLInputElement} */ (event.target).value))

/** @param {Event} event */
function onInput(event) {
  commands.previewOpacity(props.bodyId, alphaOf(event), props.subPart, props.themeColor)
}

/** @param {Event} event */
function onChange(event) {
  commands.setOpacity(props.bodyId, alphaOf(event), props.subPart)
}

function onSeeThrough() {
  commands.setOpacity(props.bodyId, committed.value < 1 ? 1 : SEE_THROUGH_ALPHA, props.subPart)
}
</script>

<template>
  <div class="opacity" data-testid="color-opacity-row">
    <div class="opacity__head">
      <label class="opacity__label" :for="sliderId">Opacity</label>
      <output class="opacity__value" :for="sliderId" data-testid="color-opacity-value">{{ percent }} %</output>
      <BaseButton data-testid="color-see-through" :pressed="alpha < 1" :disabled="hidden" @click="onSeeThrough">
        See-through
      </BaseButton>
    </div>
    <!-- `pointercancel`: a touch that turned into a scroll of the sheet never gets a `change`. -->
    <input
      :id="sliderId"
      class="opacity__slider"
      type="range"
      :min="MIN_OPACITY * 100"
      max="100"
      :step="OPACITY_STEP_PERCENT"
      data-testid="color-opacity"
      :aria-label="`Opacity of ${name} in percent`"
      :value="percent"
      :disabled="hidden"
      @input="onInput"
      @change="onChange"
      @pointercancel="commands.cancelPreview()"
    />
    <p v-if="hidden" class="opacity__note" data-testid="color-opacity-note">
      A hidden part is always drawn faint. Untick Hidden by default to set its opacity.
    </p>
  </div>
</template>

<style scoped>
.opacity {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.opacity__head {
  display: flex;
  align-items: center;
  gap: var(--space-4h);
}

.opacity__label {
  font-size: var(--text-size-sm);
  color: var(--text-1);
}

.opacity__value {
  flex: 1;
  min-width: 0;
  font-family: var(--font-mono);
  color: var(--text-2);
}

/* The slider fills the Inspector's width, and both the control and its thumb are a full tap
   target tall (`TODO/ui-174`). `pan-y` leaves a vertical swipe on it scrolling the phone sheet. */
.opacity__slider {
  appearance: none;
  width: 100%;
  height: var(--tap);
  margin: 0;
  background: transparent;
  cursor: pointer;
  touch-action: pan-y;
}

.opacity__slider::-webkit-slider-runnable-track {
  height: var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--surface-2);
}

.opacity__slider::-moz-range-track {
  height: var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-pill);
  background: var(--surface-2);
}

.opacity__slider::-webkit-slider-thumb {
  appearance: none;
  width: var(--space-8);
  height: var(--tap);
  /* Centres the thumb on the track, which WebKit and Chromium do not do for a taller thumb. */
  margin-top: calc((var(--space-4) - var(--tap)) / 2 - 1px);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--accent);
}

.opacity__slider::-moz-range-thumb {
  width: var(--space-8);
  height: var(--tap);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--accent);
}

.opacity__slider:focus-visible {
  outline: var(--focus-ring);
  outline-offset: 2px;
}

.opacity__slider:disabled {
  cursor: default;
  opacity: 0.45;
}

.opacity__note {
  margin: 0;
  font-size: var(--text-size-sm);
  color: var(--text-2);
}
</style>
