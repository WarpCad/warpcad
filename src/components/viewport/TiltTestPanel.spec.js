// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
// @ts-nocheck
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useTiltTestStore } from '../../stores/tiltTest.js'
import TiltTestPanel from './TiltTestPanel.vue'

enableAutoUnmount(afterEach)

/**
 * `TODO/ui-231`: the degrees field shows the angle to one decimal, the slider's step, while the
 * angle itself stays as it was, and an untouched field writes nothing back.
 */

/** The tip angle of a 60 × 60 × 200 box. */
const TIP_DEG = (Math.atan(30 / 100) * 180) / Math.PI

let pinia
beforeEach(() => {
  pinia = createPinia()
  setActivePinia(pinia)
})

async function open(angleDeg = TIP_DEG) {
  const tilt = useTiltTestStore()
  const setAngle = vi.spyOn(tilt, 'setAngle')
  tilt.step = 'tilt'
  tilt.angleDeg = angleDeg
  const wrapper = mount(TiltTestPanel, { global: { plugins: [pinia], stubs: { teleport: true } }, attachTo: document.body })
  const input = wrapper.get('[data-testid="tilt-degrees"]')
  return { tilt, setAngle, input }
}

describe('TiltTestPanel degrees field (TODO/ui-231)', () => {
  it.each([
    [TIP_DEG, '16.7'],
    [0, '0'],
    [10, '10'],
    [-44.84, '-44.8'],
    [-0.04, '0'],
  ])('shows %s° as %s', async (angleDeg, text) => {
    const { input } = await open(angleDeg)
    expect(input.element.value).toBe(text)
  })

  it('leaves the angle alone when the field is focused and left, or Enter is pressed, untouched', async () => {
    const { tilt, setAngle, input } = await open()
    await input.trigger('focus')
    await input.trigger('blur')
    await input.trigger('focus')
    await input.trigger('keydown', { key: 'Enter' })
    await input.trigger('change')
    expect(setAngle).not.toHaveBeenCalled()
    expect(tilt.angleDeg).toBe(TIP_DEG)
  })

  it.each([
    ['16.69', 16.69],
    ['16.', 16],
    ['16.7', 16.7],
  ])('takes %s typed as it is typed', async (text, degrees) => {
    const { setAngle, input } = await open()
    await input.trigger('focus')
    input.element.value = text
    await input.trigger('input')
    expect(input.element.value).toBe(text)
    await input.trigger('blur')
    expect(setAngle).toHaveBeenCalledWith(degrees)
  })
})
