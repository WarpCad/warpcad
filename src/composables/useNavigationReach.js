// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * How far up from the window's foot the view's navigation controls reach (`TODO/ui-221`, `ui-224`), so a
 * panel hung in the same corner can stop above them. Measured, not listed: the pad, its one-icon form, the
 * gear's preset list and the Section panel all differ in height, and a bottom sheet moves them.
 *
 * @module composables/useNavigationReach
 */

import { onBeforeUnmount, ref, watch } from 'vue'

/** The chrome, then what opens above it without changing its box. */
const PARTS = ['[data-testid="navigation-chrome"]', '[data-testid="nav-settings-panel"]', '[data-testid="section-panel"]']

/**
 * @param {() => boolean} isOpen
 * @returns {import('vue').Ref<number>} CSS px from the window's foot to the highest of those, 0 while
 *   closed or where there are none.
 */
export function useNavigationReach(isOpen) {
  const reachPx = ref(0)
  /** @type {ResizeObserver | null} */
  let sizes = null
  /** @type {MutationObserver | null} */
  let children = null

  function measure() {
    let topPx = window.innerHeight
    for (const selector of PARTS) {
      const element = document.querySelector(selector)
      if (element === null) continue
      sizes?.observe(element)
      const box = element.getBoundingClientRect()
      if (box.height > 0) topPx = Math.min(topPx, box.top)
    }
    reachPx.value = Math.max(0, Math.ceil(window.innerHeight - topPx))
  }

  function stop() {
    sizes?.disconnect()
    children?.disconnect()
    sizes = null
    children = null
    reachPx.value = 0
  }

  watch(
    isOpen,
    (open) => {
      stop()
      const chrome = open ? document.querySelector(PARTS[0]) : null
      if (chrome === null || typeof ResizeObserver === 'undefined') return
      sizes = new ResizeObserver(measure)
      // The view (a window or a dock resizing it) and its hidden bottom inset (a sheet moving the chrome).
      for (const element of [document.querySelector('[data-testid="viewport"]'), document.querySelector('.viewport__covered')]) {
        if (element !== null) sizes.observe(element)
      }
      children = new MutationObserver(measure)
      children.observe(chrome, { childList: true, subtree: true })
      measure()
    },
    { flush: 'post', immediate: true },
  )
  onBeforeUnmount(stop)

  return reachPx
}
