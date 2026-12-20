<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- A `BaseButton` with `pressed` (testing-072): a single on/off toggle, not a single-choice row (ui-122). -->
<script setup>
/**
 * The header bar's **History** toggle (`TODO/ui-032`).
 *
 * The third slot in the cross-cutting "document bar" cluster
 * (`docs/decisions/interaction-model-qa.md`), sized to land beside Undo/Redo
 * and the save-status chip without moving either — `HistoryControls.vue`'s own
 * module note reserved the space for exactly this.
 *
 * §13: **default closed on every device, every load**, and not persisted. The
 * viewport stays clear until the user asks for the panel.
 */
import BaseButton from '../controls/BaseButton.vue'
import { useTimelineStore } from '../../stores/timeline.js'

const timeline = useTimelineStore()
</script>

<template>
  <BaseButton
    class="timeline-toggle header-button header-button--icon-compact"
    :pressed="timeline.open"
    data-testid="timeline-toggle"
    :title="timeline.open ? 'Close History' : 'Open History'"
    :aria-label="timeline.open ? 'Close History' : 'Open History'"
    :data-step-count="timeline.stepCount"
    @click="timeline.toggle()"
  >
    <span class="timeline-toggle__glyph" aria-hidden="true">☰</span>
    <!-- Icon + label at ≥820px, icon-only below, per the header's width budgets
         (`AppView.vue`): the word does not fit and the accessible name above
         carries it instead. -->
    <span class="timeline-toggle__label">History</span>
  </BaseButton>
</template>

<style scoped>
.base-button.timeline-toggle {
  /* 44px minimum at every width — the one device with no keyboard shortcut is
     also the one where this is the only way in (CLAUDE.md Responsive Layout). */
  height: var(--tap);
  /* Never gives width to the row (`TODO/ui-173`): as the one button that could shrink, it lost its
     padding to a long save status. The status chip cuts its text off instead. */
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
  background: var(--surface-1);
  color: var(--text-2);
  font-size: var(--text-size-md);
  line-height: 1;
}

.timeline-toggle__glyph {
  font-size: var(--text-size-title);
}

/* `:where()` keeps these at the specificity of the rule above, under every style's own. */
.base-button.timeline-toggle:where(:hover) {
  border-color: var(--accent);
  color: var(--accent);
}

.base-button.timeline-toggle:where([aria-pressed='true']) {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 16%, var(--surface-1));
  color: var(--accent);
}

/* Phone, and the narrow header up to 819px (`TODO/ui-169`, `AppView.vue`): icon only. */
@media (max-width: 819px) {
  .timeline-toggle__label {
    display: none;
  }
}
</style>
