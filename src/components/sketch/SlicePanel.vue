<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Its aria-pressed slice buttons stay hand-built (ui-122): a list of slice tabs with per-slice controls, not a SegmentedToggle row. -->
<script setup>
/**
 * The Slices panel (`TODO/sketch-001`): the sketch's stack of outlines at different
 * heights. One slice is the common case; two or more, each with one closed outline, is
 * what **Loft** skins through — the ribs of a wing.
 *
 * Each row is a slice: its name, its Z offset (mm, along the body's own Z), and a radio
 * to make it the active slice — the one new strokes go onto and the one the camera looks
 * at. Inactive slices draw ghosted in the viewport so the stack stays visible.
 *
 * Under each row, the slice's **Offset** (X, Y mm) and **Twist** (°) (`TODO/sketch-008`): the
 * whole slice shifted and turned about its own origin in the built body — a wing tip swept back
 * and washed out without redrawing it. The editor keeps drawing the slice untransformed.
 * When the Loft cannot follow the turn between two slices, the upper one's row says so and
 * what to do (`TODO/ui-230`).
 *
 * Under the list, the active slice's **Reference image** group (`TODO/sketch-003`); each
 * row carries its photo's badge — *Not to scale* until Set scale is applied — or says the
 * photo was removed because a load could not verify it as a safe image.
 */
import ReferenceImagePanel from './ReferenceImagePanel.vue'
import NumberField from '../controls/NumberField.vue'
import { useSketchEditorStore } from '../../stores/sketchEditor.js'
import BaseButton from '../controls/BaseButton.vue'

const editor = useSketchEditorStore()
const emit = defineEmits(['activate'])

/** @param {number} index @param {number} value */
function commitZ(index, value) {
  editor.setSliceOffset(index, value)
  if (index === editor.activeSlice) emit('activate', index)
}

/**
 * @param {number} index
 * @param {'x' | 'y' | 'twist'} which
 * @param {number} value
 */
function commitTransform(index, which, value) {
  const slice = editor.draft.slices[index]
  if (which === 'twist') editor.setSliceTransformOf(index, { rotateDeg: value })
  else {
    const [x, y] = slice.offsetMm ?? [0, 0]
    editor.setSliceTransformOf(index, { offsetMm: which === 'x' ? [value, y] : [x, value] })
  }
}

/**
 * @param {import('../../sketch/profile.js').Slice} slice
 * @param {'x' | 'y' | 'twist'} which
 * @returns {number}
 */
function transformValue(slice, which) {
  if (which === 'twist') return slice.rotateDeg ?? 0
  return (slice.offsetMm ?? [0, 0])[which === 'x' ? 0 : 1]
}

/**
 * @param {import('../../sketch/profile.js').Slice} slice
 * @returns {string} What the row says about its Twist, or `''`.
 */
function twistMessage(slice) {
  const note = editor.previewTwistNotes[slice.id]
  if (!note) return ''
  return `Too much twist from Slice ${note.fromRow} to follow, so other corners are joined. Bring the two Twists closer, or add a slice in between with Twist ${note.halfwayDeg}°.`
}

/** @param {number} index */
function activate(index) {
  editor.setActiveSlice(index)
  emit('activate', index)
}

function add() {
  editor.addSliceAbove()
  emit('activate', editor.activeSlice)
}

function remove() {
  editor.deleteActiveSlice()
  emit('activate', editor.activeSlice)
}
</script>

<template>
  <div class="slices" data-testid="sketch-slices-panel">
    <ol class="slices__list">
      <li
        v-for="(slice, index) in editor.draft.slices"
        :key="slice.id"
        class="slices__row"
        :class="{ 'slices__row--active': index === editor.activeSlice }"
        :data-testid="`sketch-slice-row-${index}`"
        :data-active="index === editor.activeSlice ? 'true' : 'false'"
      >
        <button
          type="button"
          class="slices__pick"
          :aria-pressed="index === editor.activeSlice"
          :data-testid="`sketch-slice-pick-${index}`"
          @click="activate(index)"
        >
          Slice {{ index + 1 }}
          <span class="slices__count">{{ slice.profiles.length }} outline{{ slice.profiles.length === 1 ? '' : 's' }}</span>
          <span
            v-if="editor.sliceImages[index]?.state === 'ok'"
            class="slices__badge"
            :class="{ 'slices__badge--warn': !editor.sliceImages[index].placement?.calibration }"
            :data-testid="`sketch-slice-image-badge-${index}`"
          >{{ editor.sliceImages[index].badge }}</span>
          <span
            v-else-if="editor.sliceImages[index]?.state === 'removed'"
            class="slices__badge slices__badge--warn"
            :data-testid="`sketch-slice-image-removed-${index}`"
            :title="editor.sliceImages[index].removedBecause === 'off' ? 'Reference image is switched off in History' : 'Reference image removed — it couldn\'t be verified as a safe image'"
          >{{ editor.sliceImages[index].removedBecause === 'off' ? 'Reference image is switched off in History' : "Reference image removed — it couldn't be verified as a safe image" }}</span>
        </button>
        <label class="slices__z">
          <span>Z</span>
          <NumberField
            unit="mm"
            :aria-label="`Slice ${index + 1} offset in millimetres`"
            :data-testid="`sketch-slice-z-${index}`"
            :model-value="slice.zMm"
            @update:model-value="commitZ(index, $event)"
          />
          <span class="slices__unit">mm</span>
        </label>
        <div class="slices__transform">
          <label class="slices__z">
            <span>Offset X</span>
            <NumberField
            unit="mm"
            :aria-label="`Slice ${index + 1} offset X in millimetres`"
            :data-testid="`sketch-slice-offset-x-${index}`"
            :model-value="transformValue(slice, 'x')"
            @update:model-value="commitTransform(index, 'x', $event)"
          />
          </label>
          <label class="slices__z">
            <span>Y</span>
            <NumberField
            unit="mm"
            :aria-label="`Slice ${index + 1} offset Y in millimetres`"
            :data-testid="`sketch-slice-offset-y-${index}`"
            :model-value="transformValue(slice, 'y')"
            @update:model-value="commitTransform(index, 'y', $event)"
          />
            <span class="slices__unit">mm</span>
          </label>
          <label class="slices__z" title="Twist turns the slice counter-clockwise seen from above, about its origin. On a wing with the leading edge at the origin, a positive twist lifts the trailing edge (washout); a negative twist is wash-in.">
            <span>Twist</span>
            <NumberField
            unit="deg"
            :aria-label="`Slice ${index + 1} twist in degrees`"
            :data-testid="`sketch-slice-twist-${index}`"
            :aria-describedby="twistMessage(slice) ? `sketch-slice-twist-note-${slice.id}` : undefined"
            :model-value="transformValue(slice, 'twist')"
            @update:model-value="commitTransform(index, 'twist', $event)"
          />
            <span class="slices__unit">°</span>
          </label>
        </div>
        <p
          :id="`sketch-slice-twist-note-${slice.id}`"
          class="slices__note"
          role="status"
          :data-testid="`sketch-slice-twist-note-${index}`"
        >{{ twistMessage(slice) }}</p>
      </li>
    </ol>
    <div class="slices__actions">
      <BaseButton size="compact" data-testid="sketch-slice-add" @click="add">＋ Slice</BaseButton>
      <BaseButton
        size="compact"
        data-testid="sketch-slice-delete"
        :disabled="editor.draft.slices.length <= 1"
        :title="editor.draft.slices.length <= 1 ? 'A sketch needs at least one slice' : 'Delete the active slice and its outlines'"
        @click="remove"
      >
        Delete slice
      </BaseButton>
    </div>
    <ReferenceImagePanel />
  </div>
</template>

<style scoped>
.slices {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.slices__list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.slices__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-1);
  border-radius: var(--radius-sm);
}

.slices__row--active {
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}

.slices__pick {
  flex: 1 1 auto;
  min-height: var(--tap-compact);
  display: flex;
  align-items: baseline;
  gap: var(--space-4);
  padding: 0 var(--space-4);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font-size: var(--text-size-sm);
  text-align: left;
  white-space: nowrap;
  min-width: 0;
  cursor: pointer;
}

.slices__row--active .slices__pick {
  border-color: var(--accent);
}

.slices__count {
  color: var(--text-3);
  font-size: var(--text-size-xs);
  white-space: nowrap;
}

.slices__badge {
  min-width: 0;
  margin-left: auto;
  overflow: hidden;
  padding: 0 var(--space-3);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--accent) 18%, transparent);
  color: var(--text-2);
  font-size: var(--text-size-2xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.slices__badge--warn {
  background: color-mix(in srgb, var(--warn) 22%, transparent);
}

.slices__z {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-size-sm);
  color: var(--text-2);
}

.slices__z input {
  width: 64px;
  min-height: var(--tap-compact);
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-0);
  color: var(--text-1);
  font-size: var(--text-size-md);
}

.slices__transform {
  flex: 1 0 100%;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  padding-left: var(--space-4);
}

.slices__transform input {
  width: 52px;
}

/* A live region has to be there before its words are: empty, it takes no room. */
.slices__note {
  flex: 1 0 100%;
  margin: 0;
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--warn) 22%, transparent);
  color: var(--text-1);
  font-size: var(--text-size-xs);
}

.slices__note:empty {
  position: absolute;
  padding: 0;
}

.slices__unit {
  color: var(--text-3);
  font-size: var(--text-size-xs);
}

.slices__actions {
  display: flex;
  gap: var(--space-3);
}

</style>
