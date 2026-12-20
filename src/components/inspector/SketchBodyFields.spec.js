// SPDX-License-Identifier: AGPL-3.0-or-later
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, mount } from '@vue/test-utils'

import SketchBodyFields from './SketchBodyFields.vue'

vi.mock('../../core/paramEdit.js', async (importOriginal) => ({
  .../** @type {object} */ (await importOriginal()),
  currentParamsOf: () => ({ extrusion: { method: 'linear', heightMm: 10, twistDeg: 0 } }),
}))
vi.mock('../../composables/useParamCommands.js', () => ({
  useParamCommands: () => ({ setParams: () => { throw new Error('That height cannot be built.') } }),
}))
vi.mock('../../composables/useSketchEditorCommands.js', () => ({
  useSketchEditorCommands: () => ({ canEdit: () => ({ editable: true, reason: '' }) }),
}))

enableAutoUnmount(afterEach)

describe('SketchBodyFields: a refused edit (TODO/ui-197)', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('announces the refusal as an alert', async () => {
    const wrapper = mount(SketchBodyFields, { props: { body: /** @type {any} */ ({ id: 'sketch-1' }) } })
    wrapper.findComponent({ name: 'NumberField' }).vm.$emit('update:modelValue', 20)
    await wrapper.vm.$nextTick()
    const error = wrapper.get('[data-testid="inspector-sketch-error"]')
    expect(error.attributes('role')).toBe('alert')
    expect(error.text()).toBe('That height cannot be built.')
  })
})
