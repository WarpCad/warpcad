<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The Section control's plane, drawn over the viewport (`TODO/FIND-ui-175`): the translucent
 * quadrilateral where the plane meets the scene's box, and a round handle at its centre that drags
 * the plane along its axis. It projects with the same `src/render/cutPlane.js` annotation the Split
 * sheet's `CutPlaneOverlay.vue` uses, and moves with the same {@link cutPlaneDragDeltaMm} drag
 * math, so the two planes behave alike. Only the handle takes pointer events.
 *
 * The handle is a 44 px target at every width. `data-section-mm` and `data-axis-x/y` are for specs.
 */
import { computed } from 'vue'

import { cutPlaneDragDeltaMm } from '../../render/cutPlane.js'
import { useSectionViewStore } from '../../stores/sectionView.js'

const props = defineProps({
  /** `src/render/cutPlane.js`'s annotation, mutated in place each frame. */
  annotation: {
    type: /** @type {import('vue').PropType<import('../../render/cutPlane.js').CutPlaneAnnotation>} */ (Object),
    required: true,
  },
})

const section = useSectionViewStore()
const shown = computed(() => section.on && props.annotation.visible)

/** The drag in progress. Plain, not reactive. */
const drag = { pointerId: -1, lastX: 0, lastY: 0, startMm: 0, travelMm: 0 }

/** @param {PointerEvent} event */
function onDown(event) {
  event.preventDefault()
  event.stopPropagation()
  drag.pointerId = event.pointerId
  drag.lastX = event.clientX
  drag.lastY = event.clientY
  drag.startMm = section.offsetMm
  drag.travelMm = 0
  try {
    ;/** @type {Element} */ (event.currentTarget).setPointerCapture(event.pointerId)
  } catch {
    // A synthetic pointer (a spec) has no capture to take; moves still arrive on the handle.
  }
}

/** Add this move's travel in millimetres, converted with the axis as projected now. @param {PointerEvent} event */
function advance(event) {
  drag.travelMm += cutPlaneDragDeltaMm(props.annotation, event.clientX - drag.lastX, event.clientY - drag.lastY)
  drag.lastX = event.clientX
  drag.lastY = event.clientY
  section.setOffset(Math.round((drag.startMm + drag.travelMm) * 10) / 10)
}

/** @param {PointerEvent} event */
function onMove(event) {
  if (event.pointerId !== drag.pointerId) return
  event.preventDefault()
  advance(event)
}

/** @param {PointerEvent} event */
function onUp(event) {
  if (event.pointerId !== drag.pointerId) return
  drag.pointerId = -1
  if (event.type !== 'pointercancel') advance(event)
}
</script>

<template>
  <svg
    v-if="shown"
    class="section-plane"
    data-testid="section-plane"
    :data-section-mm="section.offsetMm.toFixed(2)"
    :data-axis-x="annotation.axisX.toFixed(4)"
    :data-axis-y="annotation.axisY.toFixed(4)"
    :data-handle="`${annotation.handleX.toFixed(2)},${annotation.handleY.toFixed(2)}`"
    aria-hidden="true"
  >
    <polygon class="section-plane__fill" :points="annotation.points" />
    <circle
      class="section-plane__handle"
      data-testid="section-handle"
      :cx="annotation.handleX"
      :cy="annotation.handleY"
      r="22"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
    />
    <circle class="section-plane__dot" :cx="annotation.handleX" :cy="annotation.handleY" r="7" />
  </svg>
</template>

<style scoped>
.section-plane {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
  /* The handle is dragged with a finger: the browser must not claim the touch for a scroll or zoom. */
  touch-action: none;
  z-index: calc(var(--z-canvas-overlay) + 3);
}

.section-plane__fill {
  fill: var(--accent);
  fill-opacity: 0.12;
  stroke: var(--accent);
  stroke-width: 1.5;
}

.section-plane__handle {
  fill: var(--accent);
  fill-opacity: 0.22;
  stroke: var(--accent);
  stroke-width: 2;
  pointer-events: auto;
  cursor: grab;
  touch-action: none;
}

.section-plane__dot {
  fill: var(--accent);
  pointer-events: none;
}
</style>
