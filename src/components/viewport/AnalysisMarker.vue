<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The marker a strength-check card puts on the part (`TODO/ui-205`): a ring on the critical point
 * and a short label ("6.2 MPa") beside it. The viewport projects the point each frame
 * (`src/render/analysisMarker.js`); this only draws it where it is told. It is pointer-transparent,
 * so a drag or a pinch over it still orbits and zooms (ACCEPTANCE 7), and it is not a pick target.
 */
defineProps({
  annotation: { type: /** @type {import('vue').PropType<import('../../render/analysisMarker.js').AnalysisMarkerAnnotation>} */ (Object), required: true },
  label: { type: String, default: '' },
  caption: { type: String, default: 'Most stressed point' },
})
</script>

<template>
  <div
    v-if="annotation.visible"
    class="analysis-marker"
    :style="{ left: `${annotation.x}px`, top: `${annotation.y}px` }"
    role="img"
    :aria-label="`${caption}: ${label}`"
    data-testid="viewport-analysis-marker"
  >
    <span class="analysis-marker__ring" aria-hidden="true"></span>
    <span class="analysis-marker__label" data-testid="viewport-analysis-marker-label">{{ label }}</span>
  </div>
</template>

<style scoped>
.analysis-marker {
  position: absolute;
  z-index: calc(var(--z-panel) + 1);
  width: 22px;
  height: 22px;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.analysis-marker__ring {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  border: 3px solid var(--danger);
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--danger) 25%, transparent);
  box-shadow: 0 0 0 2px var(--surface-glass);
}

.analysis-marker__label {
  position: absolute;
  left: 50%;
  bottom: 100%;
  margin-bottom: var(--space-1);
  transform: translateX(-50%);
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--danger);
  border-radius: var(--radius-pill);
  background: var(--surface-glass);
  color: var(--text-1);
  font-size: var(--text-size-sm);
  font-weight: var(--weight-medium);
  white-space: nowrap;
}
</style>
