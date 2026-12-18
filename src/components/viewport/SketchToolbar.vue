<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Its aria-pressed buttons stay hand-built (ui-122): independent icon toggles, not a single-choice row. -->
<script setup>
/**
 * The Sketch toolbar — mounted only while the sketch editor is open (`TODO/sketch-001`).
 *
 * It claims the viewport's **single top-left toolbar slot**, which is why `Viewport.vue`
 * hides the Operations toolbar for the duration — the arrangement ui-020 found was the
 * only one that cleared the orientation gizmo at the 390px phone and tablet viewports.
 *
 * ## Why the tool list is hardcoded and not read from a registry
 *
 * CLAUDE.md's creation-vs-operation rule is about exactly this instinct. A sketch tool is
 * drawing-specific chrome, not a row that belongs beside Cube in the Library, and
 * "register a tool and let a generic list render it" is how the first attempt shipped a
 * menu that dumped every registered feature into one dropdown. Each tool here is named,
 * deliberately.
 *
 * Contents, in order: **Select** (an arrow — it never draws) and the four drawing tools;
 * **Curve ▾** (`TODO/sketch-008`), which opens the Curve sheet — its Place arms a placement drag;
 * the **Hole** toggle and **Delete** (a trash can) for the selected outline, both disabled
 * until exactly one outline is picked (`TODO/sketch-005`) — Delete removes the picked
 * *point* instead when one is picked (`TODO/sketch-002`); **Slices** and **Extrude ▾**, which open their panels (a bottom sheet on a
 * narrow viewport); **Done** and **Cancel**. Done is disabled with its reason printed
 * underneath whenever the draft can't be built — the document never holds a body the
 * kernel can't build.
 *
 * **Snap** (`TODO/sketch-007`) sits right after the tools: on by default, it makes every point
 * a draw gesture fixes jump onto a corner, centre, midpoint or edge of the outlines already on
 * the slice. Holding Shift turns it off for one gesture, but a phone has no Shift key — this
 * toggle is the only way to place a point freely there, so it keeps the full 44 px target.
 */
import { computed } from 'vue'

import BaseButton from '../controls/BaseButton.vue'
import IconButton from '../controls/IconButton.vue'
import NumberField from '../controls/NumberField.vue'

import { useSketchEditorCommands } from '../../composables/useSketchEditorCommands.js'
import { SKETCH_TOOLS, useSketchEditorStore } from '../../stores/sketchEditor.js'
import { isClosed } from '../../sketch/profile.js'

const editor = useSketchEditorStore()
const commands = useSketchEditorCommands()

/** @type {Record<string, { glyph: string, label: string, hint: string }>} */
const TOOL_INFO = Object.freeze({
  select: { glyph: '', label: 'Select', hint: 'Tap an outline to pick it, then change or delete it; tap empty canvas to clear. Never draws' },
  line: { glyph: '╱', label: 'Line', hint: 'Click or tap to add points — each one starts the next segment; click the first point to close; Finish or Esc leaves it open' },
  rect: { glyph: '▭', label: 'Rectangle', hint: 'Drag from one corner to the opposite corner' },
  circle: { glyph: '◯', label: 'Circle', hint: 'Drag from the centre out to the rim' },
  polygon: { glyph: '⬡', label: 'Polygon', hint: 'Drag from the centre out to a corner' },
})

const METHOD_LABELS = Object.freeze({ linear: 'Linear', revolve: 'Revolve', helical: 'Helical', outline: 'Outline', loft: 'Loft' })

const selected = computed(() => editor.selectedProfile)
const isHole = computed(() => selected.value?.role === 'hole')
const openCount = computed(
  () => editor.slice?.profiles.filter((profile) => profile.kind === 'polyline' && !isClosed(profile)).length ?? 0,
)

/** The status line: why Done is off, why the last Done failed, or a note about open outlines. */
const status = computed(() => {
  if (editor.commitError) return { tone: 'error', text: editor.commitError }
  if (editor.doneProblem) return { tone: 'warn', text: editor.doneProblem }
  if (openCount.value > 0) return { tone: 'warn', text: 'Open outline — not part of the solid' }
  if (editor.previewStatus === 'building') return { tone: 'info', text: 'Building preview…' }
  return { tone: 'info', text: '' }
})

/**
 * The Delete button's tooltip. With a point picked it deletes the **point** (`TODO/sketch-002`),
 * and when that is refused the reason is the whole tooltip, word for word.
 */
const deleteTitle = computed(() => {
  if (!selected.value) return 'Pick an outline with Select first, then delete it'
  if (editor.deleteProblem) return editor.deleteProblem
  if (editor.deleteTarget === 'vertex') return 'Delete the picked point (Delete or Backspace)'
  return 'Delete the selected outline (Delete or Backspace)'
})

function toggleHole() {
  if (!selected.value) return
  editor.setSelectedRole(isHole.value ? 'solid' : 'hole')
}

/** @param {number} value a whole number from 3 to 64, which the field has already enforced */
function onSides(value) {
  editor.polygonSides = value
}
</script>

<template>
  <div
    class="sketch-toolbar"
    data-testid="sketch-toolbar"
    :data-tool="editor.tool"
    :data-slice-count="editor.draft.slices.length"
    :data-method="editor.draft.extrusion.method"
  >
    <div class="sketch-toolbar__row">
      <div class="sketch-toolbar__group" role="group" aria-label="Sketch tools">
        <IconButton
          v-for="tool in SKETCH_TOOLS"
          :key="tool"
          bordered
          class="sketch-toolbar__btn sketch-toolbar__btn--tool"
          :pressed="editor.tool === tool"
          :label="TOOL_INFO[tool].label"
          :title="`${TOOL_INFO[tool].label} — ${TOOL_INFO[tool].hint}`"
          :data-testid="`sketch-tool-${tool}`"
          @click="editor.setTool(tool)"
        >
          <svg v-if="tool === 'select'" class="sketch-toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 3 L5 19 L9.2 15 L12 21.5 L14.6 20.3 L11.8 14 L17.5 14 Z" />
          </svg>
          <template v-else>{{ TOOL_INFO[tool].glyph }}</template>
        </IconButton>
        <NumberField
          v-if="editor.tool === 'polygon'"
          class="sketch-toolbar__sides"
          integer
          :min="3"
          :max="64"
          aria-label="Polygon sides"
          title="How many sides the next polygon gets"
          data-testid="sketch-polygon-sides"
          :model-value="editor.polygonSides"
          @update:model-value="onSides"
        />
      </div>

      <BaseButton
        narrow
        class="sketch-toolbar__btn"
        :class="{ 'sketch-toolbar__btn--open': editor.panel === 'curve' }"
        :variant="editor.tool === 'curve' ? 'primary' : 'default'"
        :aria-expanded="editor.panel === 'curve'"
        aria-label="Curve"
        title="Curve — an airfoil, an ellipse, or a smooth spline through an outline's points"
        data-testid="sketch-tool-curve"
        @click="editor.togglePanel('curve')"
      >
        Curve ▾
      </BaseButton>

      <BaseButton
        narrow
        class="sketch-toolbar__btn sketch-toolbar__btn--snap"
        :pressed="editor.snapEnabled"
        :title="
          editor.snapEnabled
            ? 'Snapping is on: new points jump to corners, centres, midpoints and edges nearby. Tap to turn it off (or hold Shift while drawing)'
            : 'Snapping is off: points go exactly where you point. Tap to turn it back on'
        "
        data-testid="sketch-snap-toggle"
        :data-snap="editor.snapEnabled ? 'on' : 'off'"
        @click="editor.toggleSnap()"
      >
        <svg class="sketch-toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 4 V12 A7 7 0 0 0 19 12 V4 M5 8 H9 M15 8 H19 M9 4 V12 A3 3 0 0 0 15 12 V4" />
        </svg>
        Snap
      </BaseButton>

      <BaseButton
        narrow
        class="sketch-toolbar__btn"
        :variant="isHole ? 'primary' : 'default'"
        :aria-pressed="isHole"
        :disabled="!selected"
        :title="selected ? 'Mark the selected outline as a Hole (or back to Solid)' : 'Tap an outline first, then mark it as a Hole'"
        data-testid="sketch-role-toggle"
        :data-role="selected?.role ?? ''"
        @click="toggleHole"
      >
        Hole
      </BaseButton>

      <IconButton
        bordered
        class="sketch-toolbar__btn sketch-toolbar__btn--icon"
        :disabled="!selected || Boolean(editor.deleteProblem)"
        :label="editor.deleteTarget === 'vertex' ? 'Delete vertex' : 'Delete outline'"
        :title="deleteTitle"
        data-testid="sketch-delete"
        :data-target="editor.deleteTarget"
        @click="editor.deleteSelection()"
      >
        <svg class="sketch-toolbar__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7 H20 M9 7 V4.5 H15 V7 M6.5 7 L7.5 20 H16.5 L17.5 7 M10 10.5 V16.5 M14 10.5 V16.5" />
        </svg>
      </IconButton>

      <BaseButton
        narrow
        class="sketch-toolbar__btn"
        :class="{ 'sketch-toolbar__btn--open': editor.panel === 'slices' }"
        :aria-expanded="editor.panel === 'slices'"
        title="Slices: add more outlines at other heights, for a Loft"
        data-testid="sketch-slices-toggle"
        @click="editor.togglePanel('slices')"
      >
        Slices {{ editor.draft.slices.length }}
      </BaseButton>
      <BaseButton
        narrow
        class="sketch-toolbar__btn"
        :class="{ 'sketch-toolbar__btn--open': editor.panel === 'extrude' }"
        :aria-expanded="editor.panel === 'extrude'"
        title="How the outlines become a solid"
        data-testid="sketch-extrude-toggle"
        @click="editor.togglePanel('extrude')"
      >
        {{ METHOD_LABELS[editor.draft.extrusion.method] }} ▾
      </BaseButton>

      <BaseButton
        narrow
        class="sketch-toolbar__btn sketch-toolbar__btn--done"
        :disabled="Boolean(editor.doneProblem)"
        :title="editor.doneProblem || 'Finish the sketch and make the solid'"
        data-testid="sketch-done"
        @click="commands.done()"
      >
        Done
      </BaseButton>
      <BaseButton
        narrow
        class="sketch-toolbar__btn"
        title="Discard every change since the editor opened"
        data-testid="sketch-cancel"
        @click="commands.cancel()"
      >
        Cancel
      </BaseButton>
    </div>
    <div v-if="editor.chainLive" class="sketch-toolbar__row sketch-toolbar__row--chain" data-testid="sketch-chain-row">
      <BaseButton
        narrow
        class="sketch-toolbar__btn sketch-toolbar__btn--chain"
        title="Finish the line and leave it open (Esc or Enter)"
        data-testid="sketch-line-finish"
        @click="editor.finishChain()"
      >
        Finish
      </BaseButton>
      <BaseButton
        narrow
        class="sketch-toolbar__btn sketch-toolbar__btn--chain"
        title="Remove the last point (Backspace)"
        data-testid="sketch-line-undo"
        @click="editor.undoPoint()"
      >
        Undo point
      </BaseButton>
    </div>
    <p v-if="editor.chainLive && editor.tool === 'line'" class="sketch-toolbar__status sketch-toolbar__status--info" data-testid="sketch-chain-hint" role="status">
      Click to add a point · Esc to finish · click the first point to close
    </p>
    <p v-if="editor.tool === 'curve' && editor.pendingCurve" class="sketch-toolbar__status sketch-toolbar__status--info" data-testid="sketch-curve-hint" role="status">
      Drag to place the {{ editor.pendingCurve.curve === 'naca4' ? 'airfoil — its leading edge follows the pointer' : 'ellipse — its centre follows the pointer' }}; release to drop it
    </p>
    <p v-if="editor.selectionStatus" class="sketch-toolbar__selection" data-testid="sketch-selection-status" role="status">
      {{ editor.selectionStatus }}
    </p>
    <p
      v-if="status.text"
      class="sketch-toolbar__status"
      :class="`sketch-toolbar__status--${status.tone}`"
      data-testid="sketch-status"
      role="status"
    >
      {{ status.text }}
    </p>
  </div>
</template>

<style scoped>
/* The viewport's top-left toolbar slot, the one the Operations toolbar occupies the rest
   of the time. Anchored left so it clears the orientation gizmo in the top-right corner
   at every width by construction (ui-020's acceptance drive killed a centred bar). */
.sketch-toolbar {
  position: absolute;
  top: 12px;
  left: 12px;
  max-width: calc(100% - 24px - 150px);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--accent);
  border-radius: var(--radius-lg);
  background: var(--surface-glass);
  backdrop-filter: var(--blur-panel);
  box-shadow: var(--shadow-overlay);
  z-index: calc(var(--z-panel) + 2);
}

.sketch-toolbar__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.sketch-toolbar__group {
  display: flex;
  gap: var(--space-2);
  align-items: center;
}

/* The toolbar's buttons are `BaseButton` (text) and `IconButton` (glyph): the look is theirs. What
   stays is this bar's density (12 px type, 10 px padding), the one state look `BaseButton` has no
   prop for (`aria-expanded`: a panel is open, so the button takes the accent), and the Done accent. */
.sketch-toolbar .sketch-toolbar__btn {
  padding: 0 var(--space-4h);
  font-size: var(--text-size-sm);
}

.sketch-toolbar .sketch-toolbar__btn--tool {
  padding: 0;
  font-size: var(--text-size-2xl);
  line-height: 1;
}

.sketch-toolbar__icon {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  vertical-align: middle;
}

/* The arrow is a solid shape, not a line drawing. */
.sketch-toolbar__btn--tool .sketch-toolbar__icon {
  fill: currentColor;
}

.sketch-toolbar .sketch-toolbar__btn--snap {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.sketch-toolbar__btn--snap:not([aria-pressed='true']) .sketch-toolbar__icon {
  opacity: 0.5;
}

.sketch-toolbar .sketch-toolbar__btn--open {
  border-color: var(--accent);
  color: var(--accent);
}

.sketch-toolbar .sketch-toolbar__btn--done:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
  font-weight: var(--weight-medium);
}

.sketch-toolbar__sides {
  width: 52px;
  min-height: var(--tap);
  padding: 0 var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--text-1);
  font-size: var(--text-size-md);
}

.sketch-toolbar__status {
  margin: 0;
  padding: 0 var(--space-1);
  font-size: var(--text-size-xs);
  line-height: 1.35;
  color: var(--text-3);
}

.sketch-toolbar__selection {
  margin: 0;
  padding: 0 var(--space-1);
  font-size: var(--text-size-sm);
  line-height: 1.35;
  font-weight: var(--weight-medium);
  color: var(--accent);
}

.sketch-toolbar__status--warn {
  color: var(--warn);
}

.sketch-toolbar__status--error {
  color: var(--danger);
}

/* `TODO/ui-134`: on a coarse pointer at tablet width and up the orientation dial is 200px with its
   padding, so this bar reserves the same 220px the Operations toolbar does. */
@media (pointer: coarse) and (min-width: 600px) {
  .sketch-toolbar {
    max-width: calc(100% - 24px - 220px);
  }
}

/* A narrow viewport — the 390px phone, and the tablet, whose viewport column is also
   390px wide (ui-020 finding #2): smaller type, never a shrunken tap target. The bar
   wraps to two rows; the orientation gizmo's corner stays clear. */
@container viewport (max-width: 520px) {
  .sketch-toolbar {
    top: 8px;
    left: 8px;
    gap: var(--space-1);
    padding: var(--space-2) var(--space-3);
    /* The orientation gizmo sizes itself by the *window*, so at the tablet reference it is
       still its full ~130px inside a 390px viewport — leave room for that one. */
    max-width: calc(100% - 16px - 150px);
  }

  .sketch-toolbar__row {
    gap: var(--space-2);
  }

  .sketch-toolbar .sketch-toolbar__btn {
    min-height: var(--tap-compact);
    min-width: var(--tap-compact);
    padding: 0 var(--space-3);
    font-size: var(--text-size-xs);
  }

  .sketch-toolbar .sketch-toolbar__btn--tool,
  .sketch-toolbar .sketch-toolbar__btn--icon {
    width: var(--tap-compact);
    height: var(--tap-compact);
    padding: 0;
  }

  .sketch-toolbar .sketch-toolbar__btn--tool {
    font-size: var(--text-size-xl);
  }

  /* Select, Delete and Snap are the controls a finger needs most and a keyboard cannot
     stand in for (Snap is the phone's only way to turn snapping off — no Shift key), so they
     keep the full 44 px target the rest of the row gives up. */
  .sketch-toolbar .sketch-toolbar__btn[data-testid='sketch-tool-select'],
  .sketch-toolbar .sketch-toolbar__btn[data-testid='sketch-delete'] {
    width: var(--tap);
    height: var(--tap);
  }

  .sketch-toolbar .sketch-toolbar__btn[data-testid='sketch-snap-toggle'],
  .sketch-toolbar .sketch-toolbar__btn--chain {
    min-height: var(--tap);
    min-width: var(--tap);
  }

  .sketch-toolbar__sides {
    min-height: var(--tap-compact);
    width: 46px;
  }
}

/* A phone window: the gizmo is its compact size too, so the bar may use more of the row. */
@media (max-width: 480px) {
  .sketch-toolbar {
    max-width: calc(100% - 16px - 120px);
  }
}
</style>
