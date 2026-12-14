<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script setup>
/**
 * The **Show collisions** chip (`TODO/ui-178`): "Hits Pi › ethernet", above the gizmo of the body
 * that was moved, or at the top of the view when there is no gizmo. It moves below the gizmo when
 * there is no room above, and never sits on the navigation pad. Pointer-transparent.
 *
 * The hidden `collision-state` element says what is tinted and drawn, for the e2e specs: WebGL has
 * no DOM to read.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'

import { useCollisionWatchStore } from '../../stores/collisionWatch.js'

const props = defineProps({
  /** The gizmo's screen structure (`render/annotate.js`), mutated in place each frame. */
  gizmo: {
    type: /** @type {import('vue').PropType<import('../../render/annotate.js').GizmoAnnotation>} */ (Object),
    required: true,
  },
})

/** Kept between the chip and the gizmo, the view's edges and the chrome, px. */
const GAP_PX = 8

const store = useCollisionWatchStore()
const anchor = ref(/** @type {HTMLElement | null} */ (null))
const chip = ref(/** @type {HTMLElement | null} */ (null))
/** The chip's size and what it must stay clear of, view pixels. Measured, never per frame. */
const room = shallowRef(
  /** @type {{ width: number, height: number, chipWidth: number, chipHeight: number, clear: { left: number, top: number, right: number, bottom: number }[] } | null} */ (null),
)

const solidCount = computed(() => (store.solidsVersion >= 0 ? store.solids().length : 0))

function measure() {
  const view = anchor.value?.parentElement
  if (!view || !chip.value) {
    room.value = null
    return
  }
  const box = view.getBoundingClientRect()
  const clear = []
  for (const testid of ['navigation-chrome', 'operations-toolbar']) {
    const el = view.querySelector(`[data-testid="${testid}"]`)
    if (!el) continue
    const r = el.getBoundingClientRect()
    if (r.width > 0) clear.push({ left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top })
  }
  room.value = { width: box.width, height: box.height, chipWidth: chip.value.offsetWidth, chipHeight: chip.value.offsetHeight, clear }
}

/** @type {ResizeObserver | null} */
let observer = null
onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(measure)
})
onBeforeUnmount(() => observer?.disconnect())

watch(
  () => store.chip,
  async (text) => {
    observer?.disconnect()
    if (text === '') {
      room.value = null
      return
    }
    await nextTick()
    measure()
    const view = anchor.value?.parentElement
    if (!view) return
    observer?.observe(view)
    const pad = view.querySelector('[data-testid="navigation-chrome"]')
    if (pad) observer?.observe(pad)
  },
)

/** The chip's top-left, view pixels. */
const position = computed(() => {
  const at = room.value
  if (at === null) return null
  const { gizmo } = props
  let x = (at.width - at.chipWidth) / 2
  let y = GAP_PX
  if (gizmo.visible) {
    // How far the handles reach from the body's middle.
    let reach = 0
    for (const arrow of gizmo.arrows) if (arrow.visible) reach = Math.max(reach, Math.hypot(arrow.tipX - gizmo.originX, arrow.tipY - gizmo.originY))
    for (const ring of gizmo.rings) if (ring.visible) reach = Math.max(reach, Math.hypot(ring.ux, ring.uy), Math.hypot(ring.vx, ring.vy))
    x = gizmo.originX - at.chipWidth / 2
    y = gizmo.originY - reach - GAP_PX - at.chipHeight
  }
  x = Math.min(Math.max(x, GAP_PX), at.width - at.chipWidth - GAP_PX)
  const covers = (/** @type {number} */ top) =>
    at.clear.find((box) => x < box.right + GAP_PX && x + at.chipWidth > box.left - GAP_PX && top < box.bottom + GAP_PX && top + at.chipHeight > box.top - GAP_PX)
  // No room above: go below the gizmo instead.
  if (y < GAP_PX || covers(y)) {
    const below = gizmo.visible ? 2 * gizmo.originY - y - at.chipHeight : GAP_PX
    y = Math.min(Math.max(below, GAP_PX), at.height - at.chipHeight - GAP_PX)
  }
  // Whatever it still lands on, it sits above it.
  const hit = covers(y)
  if (hit) y = Math.max(GAP_PX, hit.top - GAP_PX - at.chipHeight)
  return { left: `${x}px`, top: `${y}px` }
})
</script>

<template>
  <span
    ref="anchor"
    hidden
    data-testid="collision-state"
    :data-on="store.on ? 'true' : 'false'"
    :data-tints="store.tinted.join('|')"
    :data-solids="solidCount"
  ></span>
  <p
    v-if="store.chip !== ''"
    ref="chip"
    class="collision-chip"
    :style="position ?? { visibility: 'hidden' }"
    role="status"
    data-testid="collision-chip"
  >
    {{ store.chip }}
  </p>
</template>

<style scoped>
.collision-chip {
  position: absolute;
  top: 0;
  left: 0;
  z-index: calc(var(--z-panel) + 1);
  box-sizing: border-box;
  width: max-content;
  max-width: min(320px, calc(100% - 16px));
  margin: 0;
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--danger);
  border-radius: var(--radius-pill);
  background: var(--surface-glass);
  color: var(--text-1);
  font-size: var(--text-size-sm);
  line-height: 1.3;
  overflow-wrap: anywhere;
  pointer-events: none;
}
</style>
