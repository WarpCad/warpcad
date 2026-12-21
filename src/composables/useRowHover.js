// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * `TODO/ui-199`: when a list row may highlight its body in the 3D view, shared by every surface that does it
 * (the object list, the Prompts view, the repair dialog). The rules come from `TODO/ui-049`: a hover is a
 * **real mouse** moving, never a touch and never the phantom mouse WebKit leaves at a tap point after a
 * reflow; a focus counts only when it came from the keyboard, not as a press's own focus.
 *
 * @module composables/useRowHover
 */

import { onBeforeUnmount, onMounted } from 'vue'

/** A focus this soon after a press is the press's own focus, not a keyboard user arriving. */
export const PRESS_FOCUS_MS = 800

/**
 * The input rules for a row that lights a body on hover or focus. Call once per surface, in `setup`.
 *
 * - Hover: use `pointermove` (not `pointerenter`) and ask {@link isRealMouse}. After a touch tap, WebKit keeps
 *   a phantom mouse at the tap point and, when the panel reflows under it, fires mouse-typed pointer events at
 *   whatever row slid there. A mouse event within 2 px of the last touch or pen press is that phantom; a mouse
 *   anywhere else means a real mouse has taken over.
 * - Focus: call {@link notePress} on a press inside the surface; {@link isKeyboardFocus} is then false for
 *   {@link PRESS_FOCUS_MS}, so a tap does not light a row through the focus it causes.
 *
 * @returns {{
 *   isRealMouse: (event: PointerEvent) => boolean,
 *   notePress: () => void,
 *   isKeyboardFocus: () => boolean,
 * }}
 */
export function useRowHover() {
  /** @type {{ x: number, y: number } | null} Where the last touch or pen press was, until a mouse moves elsewhere. */
  let phantomAt = null
  /** When a pointer last pressed inside the surface (`performance.now()`), so its focus is not keyboard focus. */
  let pressedAt = -Infinity

  /** @param {PointerEvent} event */
  function onWindowPointerDown(event) {
    if (event.pointerType !== 'mouse') phantomAt = { x: event.clientX, y: event.clientY }
  }

  onMounted(() => window.addEventListener('pointerdown', onWindowPointerDown, { capture: true, passive: true }))
  onBeforeUnmount(() => window.removeEventListener('pointerdown', onWindowPointerDown, { capture: true }))

  /**
   * Whether a pointer event is a real mouse moving, not a touch, a pen or WebKit's phantom mouse.
   *
   * @param {PointerEvent} event
   * @returns {boolean}
   */
  function isRealMouse(event) {
    if (event.pointerType !== 'mouse') return false
    if (phantomAt) {
      if (Math.abs(event.clientX - phantomAt.x) < 2 && Math.abs(event.clientY - phantomAt.y) < 2) return false
      phantomAt = null
    }
    return true
  }

  /** Record that a pointer pressed inside the surface now. */
  function notePress() {
    pressedAt = performance.now()
  }

  /**
   * Whether a focus arriving now is a keyboard user's, not the focus a press just caused.
   *
   * @returns {boolean}
   */
  function isKeyboardFocus() {
    return performance.now() - pressedAt >= PRESS_FOCUS_MS
  }

  return { isRealMouse, notePress, isKeyboardFocus }
}
